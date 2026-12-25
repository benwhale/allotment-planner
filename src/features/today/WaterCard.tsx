import { Fragment, useState } from 'react';
import { useSheet } from '@/app/shell';
import { describeReasons } from '@/domain/reasons';
import { nameList, pouredWords, pourFigure } from '@/domain/tasks';
import type { ISODate } from '@/domain/types';
import { type AdvisedBedWater, adviceWords, usualSource } from '@/domain/water';
import { logWatering, removeWatering, usePlotWater } from '@/services/water';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { plural } from '@/ui/format';
import { WaterIcon } from '@/ui/icons';
import { RainIcon } from '@/ui/icons/weather';
import { TickBox } from '@/ui/TickBox';
import { StateBadge } from '@/ui/Water';
import { AmountDialog, type Round } from './AmountDialog';
import { useDay } from './day';
import { save, say } from './save';

/** The driest beds stand here. The others are a tap away, and "Water all" is for every one. */
const LISTED = 6;

/** Which beds to water, how much each one wants, and which can wait for the rain. */
export function WaterCard() {
  const { today, plot, names, thirsty, waiting, ticks } = useDay();
  const { butts, lastButt } = usePlotWater();
  const [changing, setChanging] = useState<Round | null>(null);
  const [isAll, setIsAll] = useState(false);

  const nameOf = (bedId: string) => names.bed(bedId) ?? 'A bed';

  /** Says what was poured. Returns the way back. */
  const sayPoured = (round: Round) =>
    say(round.said, round.steps, {
      detail: () =>
        pouredWords(round.events, plot.defaults, butts.get(round.events[0]?.sourceButtId ?? '')),
      otherAction: { label: 'Change amount', run: () => setChanging(round) },
      onUndone: ticks.letGo,
    });

  const water = (...beds: AdvisedBedWater[]) => {
    const [first] = beds;
    if (!first) return;
    const said = `Watered ${beds.length === 1 ? nameOf(first.bedId) : plural(beds.length, 'bed')}`;
    const pour = async () => {
      const { defaults } = plot;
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
      beds.map((bed) => bed.bedId),
      pour(),
    );
  };

  /** Its message went when the dialog opened, and the way back with it. So it is said again. */
  const onAmountClose = async (latest: Promise<Round>) => {
    setChanging(null);
    sayPoured(await latest);
  };

  const rest = thirsty.filter((bed) => !ticks.isTicked(bed.bedId));
  const groups = byAdvice(thirsty, today);
  const isLong = thirsty.length > LISTED + 1;
  const listed = new Set(
    groups.flatMap((group) => group.beds).slice(0, isLong && !isAll ? LISTED : undefined),
  );
  return (
    <>
      {(thirsty.length > 0 || waiting.length > 0) && (
        <Card
          title={thirsty.length > 0 ? 'Needs water' : 'No need to water'}
          aside={
            thirsty.length > 0 && (
              <Button
                variant="water"
                icon={WaterIcon}
                disabled={rest.length === 0}
                onClick={() => water(...rest)}
              >
                {waterWords(rest.length || thirsty.length)}
              </Button>
            )
          }
        >
          {groups.map(({ words, beds }) => {
            const shown = beds.filter((bed) => listed.has(bed));
            return (
              shown.length > 0 && (
                <Fragment key={words}>
                  {words && <p className="py-1 text-small">{words}</p>}
                  <List label={words ? `Beds to water. ${words}` : 'Beds to water'}>
                    {shown.map((bed) => (
                      <BedRow
                        key={bed.bedId}
                        bed={bed}
                        name={nameOf(bed.bedId)}
                        onWater={() => water(bed)}
                      />
                    ))}
                  </List>
                </Fragment>
              )
            );
          })}
          {isLong && (
            <Button variant="quiet" className="-ml-4" onClick={() => setIsAll(!isAll)}>
              {isAll ? 'Show fewer' : `Show ${thirsty.length - LISTED} more beds`}
            </Button>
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

const waterWords = (beds: number): string => (beds === 1 ? 'Water it' : `Water all ${beds}`);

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

/** A bed with how much it wants, how soon, and whose roots are drinking with it. */
function BedRow({
  bed: { bedId, state, reasons, needLitres, soakLitres },
  name,
  onWater,
}: {
  bed: AdvisedBedWater;
  name: string;
  onWater: () => void;
}) {
  const { plot, reasonNames, ticks } = useDay();
  const { open } = useSheet();
  const isTicked = ticks.isTicked(bedId);
  const [figure, unit] = pourFigure(needLitres || soakLitres, plot.defaults);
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
        <span className="flex items-center gap-3">
          <span className="min-w-0 flex-1">{name}</span>
          <span className="shrink-0">
            <span className="font-display text-heading">{figure}</span>{' '}
            <span className="text-small">{unit}</span>
          </span>
          <StateBadge level={state === 'today' ? 'today' : 'soon'} inColumn />
        </span>
      }
      detail={describeReasons(drinkers, reasonNames)}
      // The figure and the stamp stand at the end of the first line, and leave no room for an arrow.
      aside=""
      onSelect={() => open({ kind: 'bed', id: bedId })}
      swipe={{
        right: { label: 'Watered', icon: WaterIcon, run: () => !isTicked && onWater() },
      }}
    />
  );
}
