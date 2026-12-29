import { useState } from 'react';
import { useSheet } from '@/app/shell';
import { describeReasons, listOf } from '@/domain/reasons';
import { nameList, pouredWords, pourFigure } from '@/domain/tasks';
import type { ISODate, Plot } from '@/domain/types';
import {
  type AdvisedBedWater,
  adviceWords,
  forWhom,
  planRound,
  roundAdviceWords,
  roundWhereWords,
  roundWords,
  type Stop,
  usualSource,
} from '@/domain/water';
import { logWatering, removeWatering, usePlotWater } from '@/services/water';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { plural } from '@/ui/format';
import { WaterIcon } from '@/ui/icons';
import { RainIcon } from '@/ui/icons/weather';
import { More } from '@/ui/More';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { TickBox } from '@/ui/TickBox';
import { StateBadge } from '@/ui/Water';
import { AmountDialog, type Round } from './AmountDialog';
import { type Carry, useCarry } from './carry';
import { useDay } from './day';
import { save, say } from './save';

/** The first beds stand here. The others are a tap away, and the button is for every one. */
const LISTED = 3;
/** For whoever has said how much to carry, the list is the way round. */
const LISTED_ROUND = 6;
/** More cans than this, or minutes, are more than one round. It starts with what matters most. */
const MANY = 10;
/** With the number that matters most, and "All", these fit side by side on a usual phone. */
const CANS = [5, 10, 20, 30, 50];
const MINUTES = [5, 10, 20, 30, 45];
/** More beds than this are counted and not named, when there is no water left for them. */
const NAMED = 4;

/** Which beds to water first, how much each one gets, and which can wait for the rain. */
export function WaterCard() {
  const { today, plot, names, thirsty, waiting, poured, isServed, ticks } = useDay();
  const { defaults } = plot;
  const { butts, lastButt } = usePlotWater();
  const [changing, setChanging] = useState<Round | null>(null);
  const [isAll, setIsAll] = useState(false);
  const carry = useCarry(today, defaults, poured);

  const nameOf = (bedId: string) => names.bed(bedId) ?? 'A bed';

  /** Says what was poured. Returns the way back. */
  const sayPoured = (round: Round) =>
    say(round.said, round.steps, {
      detail: () =>
        pouredWords(round.events, defaults, butts.get(round.events[0]?.sourceButtId ?? '')),
      otherAction: { label: 'Change amount', run: () => setChanging(round) },
      onUndone: ticks.letGo,
    });

  const water = (...stops: Stop<AdvisedBedWater>[]) => {
    const [first] = stops;
    if (!first) return;
    const said = `Watered ${stops.length === 1 ? nameOf(first.bed.bedId) : plural(stops.length, 'bed')}`;
    const pour = async () => {
      const beds = stops.map(({ bed, litres, choice }) => ({ ...bed, needLitres: litres, choice }));
      const sourceButtId = usualSource(lastButt, beds, defaults);
      const options = { date: today, defaults, sourceButtId };
      const { result, historyId } = await logWatering(beds, { kind: 'soak' }, options);
      const undo = sayPoured({
        said,
        events: result,
        steps: historyId === null ? [] : [historyId],
      });
      return async (bedId: string) => {
        const event = result.find((e) => e.bedId === bedId);
        if (beds.length === 1 || !event) return undo();
        // All of them, but not this one.
        await save(`Not watered: ${nameOf(bedId)}`, async (label) => {
          const { historyId } = await removeWatering(event, label);
          return historyId;
        });
      };
    };
    ticks.tick(
      stops.map(({ bed }) => bed.bedId),
      pour(),
    );
  };

  /** Its message went when the dialog opened, and the way back with it. So it is said again. */
  const onAmountClose = async (latest: Promise<Round>) => {
    setChanging(null);
    sayPoured(await latest);
  };

  const all = planRound(thirsty, defaults);
  // Nobody measures the water of a drip line out from bed to bed.
  const usesCan = defaults.wateringMethod === 'can';
  const isMuch = defaults.wateringMethod !== 'drip' && all.units > MANY;
  const hasFirst = all.urgentUnits > 0 && all.urgentUnits < all.units;
  const usual = isMuch && hasFirst ? all.urgentUnits : Number.POSITIVE_INFINITY;
  const most = carry.units === undefined ? usual : carry.left;
  const { stops, next, units } = planRound(thirsty, defaults, most);
  const rest = stops.filter(({ bed }) => !ticks.isTicked(bed.bedId));
  const listed = carry.units === undefined ? LISTED : LISTED_ROUND;
  const isLong = stops.length > listed + 1;
  const rain = roundAdviceWords(
    stops.map(({ bed }) => bed),
    today,
  );
  const where = roundWhereWords(
    stops,
    (some) => nameList(some.map(({ bed }) => nameOf(bed.bedId))),
    defaults,
  );
  return (
    <>
      {(thirsty.length > 0 || waiting.length > 0) && (
        <Card
          title={thirsty.length > 0 ? 'Needs water' : 'No need to water'}
          aside={
            stops.length > 0 && (
              <Button
                variant="water"
                icon={WaterIcon}
                disabled={rest.length === 0}
                onClick={() => water(...rest)}
              >
                {waterWords(rest.length || stops.length, units === all.units)}
              </Button>
            )
          }
        >
          {thirsty.length > 0 && (
            <div className="flex flex-col gap-3 pb-2">
              {(thirsty.length > 1 || isMuch) && (
                <p>{roundWords(all, defaults, { isUnderWay: poured.length > 0, isServed })}</p>
              )}
              {rain && <p>{rain}</p>}
              {where && <p>{where}</p>}
            </div>
          )}
          {stops.length > 0 && (
            <List label="Beds to water">
              {stops.slice(0, isLong && !isAll ? listed : undefined).map((stop) => (
                <BedRow
                  key={stop.bed.bedId}
                  stop={stop}
                  name={nameOf(stop.bed.bedId)}
                  onWater={() => water(stop)}
                />
              ))}
            </List>
          )}
          {isLong && (
            <Button variant="quiet" className="-ml-4" onClick={() => setIsAll(!isAll)}>
              {isAll ? 'Show fewer' : `Show ${stops.length - listed} more beds`}
            </Button>
          )}
          {thirsty.length > 0 && (isMuch || carry.units !== undefined) && (
            // Open from the moment that somebody has chosen, because then it counts down.
            <More
              label={usesCan ? 'Carry more or fewer cans' : 'Take more or less time'}
              isOpen={carry.units !== undefined}
            >
              <div className="flex flex-col gap-3 py-2">
                {next.length > 0 && (
                  <p>
                    {stops.length === 0 &&
                      `That was your ${unitWords(carry.units ?? 0, defaults)}. `}
                    Next in line:{' '}
                    {nextWords(
                      next.map((bed) => {
                        const isStop = stops.some((stop) => stop.bed === bed);
                        return `${isStop ? 'the rest of ' : ''}${nameOf(bed.bedId)}`;
                      }),
                    )}
                    .
                  </p>
                )}
                <CarryChoice carry={carry} usual={usual} total={all.units} />
              </div>
            </More>
          )}
          {waiting.length > 0 && (
            <List label="Beds that can wait for rain">
              {byAdvice(waiting, today).map(({ words, beds }) => (
                <ListRow
                  key={words}
                  icon={RainIcon}
                  title={nameList(beds.map((bed) => nameOf(bed.bedId)))}
                  detail={words}
                />
              ))}
            </List>
          )}
        </Card>
      )}
      {changing && (
        <AmountDialog round={changing} onClose={(latest) => void onAmountClose(latest)} />
      )}
    </>
  );
}

/** How far to go. What is chosen counts from then on, so that 20 more can follow the first 20. */
function CarryChoice({ carry, usual, total }: { carry: Carry; usual: number; total: number }) {
  const { plot } = useDay();
  const usesCan = plot.defaults.wateringMethod === 'can';
  const isSpent = carry.left === 0;
  const chosen = carry.units === undefined ? usual : (carry.units ?? Number.POSITIVE_INFINITY);
  const numbers = new Set([...(usesCan ? CANS : MINUTES), usual].filter((n) => n < total));
  if (chosen < Number.POSITIVE_INFINITY) numbers.add(chosen);
  const isBegun = !isSpent && carry.left < chosen;
  return (
    <>
      <SegmentedControl
        label={`How many ${isSpent ? 'more ' : ''}${usesCan ? 'cans can you carry' : 'minutes do you have'}?`}
        showLabel
        value={isSpent ? '' : String(chosen)}
        options={[
          ...[...numbers]
            .sort((a, b) => a - b)
            .map((n) => ({ value: String(n), label: String(n) })),
          { value: String(Number.POSITIVE_INFINITY), label: 'All' },
        ]}
        onChange={(value) => {
          const units = Number(value);
          void carry.choose(units === Number.POSITIVE_INFINITY ? null : units);
        }}
      />
      {isBegun && (
        <p>
          {carry.left} of your {unitWords(chosen, plot.defaults)} {carry.left === 1 ? 'is' : 'are'}{' '}
          left.
        </p>
      )}
    </>
  );
}

const waterWords = (beds: number, isWhole: boolean): string =>
  beds === 1 ? 'Water it' : `Water ${isWhole ? 'all' : 'these'} ${beds}`;

const unitWords = (units: number, { wateringMethod }: Plot['defaults']): string =>
  plural(units, wateringMethod === 'can' ? 'can' : 'minute');

/** 'Bed 9 and Bed 1', or 'Bed 9, Bed 1, Bed 3 and 4 more', in the order in which they come. */
const nextWords = (beds: readonly string[]): string =>
  listOf(
    beds.length > NAMED ? [...beds.slice(0, NAMED - 1), `${beds.length - NAMED + 1} more`] : beds,
    'and',
  );

interface Group {
  /** What the rain ahead means for them, or null when it changes nothing. */
  words: string | null;
  beds: AdvisedBedWater[];
}

/** Beds of which the same is to be said stand together, so that it is said once. */
function byAdvice(beds: readonly AdvisedBedWater[], today: ISODate): Group[] {
  const groups = new Map<string | null, AdvisedBedWater[]>();
  for (const bed of beds) {
    const words = adviceWords(bed.advice, today);
    groups.set(words, [...(groups.get(words) ?? []), bed]);
  }
  return [...groups].map(([words, beds]) => ({ words, beds }));
}

/** A bed with how much it gets and for whom, how soon, and whose roots are drinking with it. */
function BedRow({
  stop: { bed, plantings, litres, soakUnits },
  name,
  onWater,
}: {
  stop: Stop<AdvisedBedWater>;
  name: string;
  onWater: () => void;
}) {
  const { plot, reasonNames, ticks } = useDay();
  const { open } = useSheet();
  const { bedId, state, reasons } = bed;
  const isTicked = ticks.isTicked(bedId);
  const [figure, unit] = pourFigure(litres, plot.defaults);
  const drinkers = reasons.filter((r) => r.kind === 'tree' || r.kind === 'hedge');
  return (
    <ListRow
      lead={
        <TickBox
          label={`Watered: ${name}`}
          checked={isTicked}
          onChange={(on) => (on ? onWater() : ticks.untick(bedId))}
        />
      }
      title={
        // On a narrow phone the figure and the stamp go under the name, which keeps its words whole.
        <span className="flex flex-wrap items-center gap-x-3">
          <span className="min-w-24 flex-1">{name}</span>
          <span className="flex max-w-full flex-wrap items-center gap-x-3">
            <span>
              <span className="font-display text-heading">{figure}</span>{' '}
              <span className="text-small">{unit}</span>
            </span>
            <StateBadge level={state === 'today' ? 'today' : 'soon'} inColumn />
          </span>
        </span>
      }
      detail={[
        forWhom(plantings, (cropId) => reasonNames.crops?.(cropId)),
        soakUnits && `A good soak would take ${unitWords(soakUnits, plot.defaults)}.`,
        describeReasons(drinkers, reasonNames),
      ]
        .filter(Boolean)
        .join(' ')}
      // The figure and the stamp stand at the end of the first line, and leave no room for an arrow.
      aside=""
      onSelect={() => open({ kind: 'bed', id: bedId })}
      swipe={{
        right: { label: 'Watered', icon: WaterIcon, run: () => !isTicked && onWater() },
      }}
    />
  );
}
