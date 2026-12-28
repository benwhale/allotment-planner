import { ClipboardList, Lock, SquareDashed } from 'lucide-react';
import { type ReactNode, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Screen, useSaving, useToday } from '@/app/shell';
import { CropTile } from '@/art';
import { amountWords, varietyNameOf } from '@/domain/grow-list/words';
import { listOf } from '@/domain/reasons';
import { seasonAfter } from '@/domain/rotation';
import { cropNoun, titleOf } from '@/domain/schedule';
import {
  type BedDraft,
  type PassedOver,
  type Placement,
  reopened,
  type Standing,
  spareGround,
  type Unplaced,
  type Wanted,
} from '@/domain/suggest';
import type { ISODate } from '@/domain/types';
import { BedReasons } from '@/ui/BedReasons';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { More } from '@/ui/More';
import { Split } from '@/ui/Split';
import { CropSheet } from './CropSheet';
import { DraftPicture } from './DraftPicture';
import { type Drafted, useDraft } from './data';
import {
  PLOT,
  pathToBed,
  pathToBeds,
  pathToChoose,
  pathToPlanting,
  pathToSketch,
  YEAR,
} from './paths';
import { SeedForDraft } from './SeedForDraft';
import { SpareGround } from './SpareGround';
import { type Tweaks, tweaksOf } from './tweaks';
import { doneWords, placeWords, reasonsOf, standingWords, summaryWords, whyWords } from './words';

/** "Draft my plan": a place in the plot for everything on the grow list, to be changed at will. */
export function DraftScreen() {
  const [params] = useSearchParams();
  const today = useToday();
  const asked = Number(params.get('season'));
  const season = asked > 2000 && asked < 2100 ? Math.round(asked) : seasonAfter(today);
  const drafted = useDraft(season);
  return (
    <Screen
      title="Draft my plan"
      subtitle={`For ${season}. A draft is no plan until you use it.`}
      back={YEAR}
      wide
    >
      {drafted ? <Pages key={season} drafted={drafted} /> : <Loading />}
    </Screen>
  );
}

/** The draft, or what has to come before it. */
function Pages({ drafted }: { drafted: Drafted }) {
  const { input, isBlank } = drafted;
  const navigate = useNavigate();
  const tweaks = useMemo(() => tweaksOf(drafted), [drafted]);
  const [isBeginning, setBeginning] = useState(isBlank);
  const hasStarted = useRef(false);
  useEffect(() => {
    if (!isBeginning || hasStarted.current) return;
    hasStarted.current = true;
    // The places come with the grow list, which can take a moment longer.
    void tweaks.begin().then((hasPlaces) => {
      if (!hasPlaces) setBeginning(false);
    });
  }, [isBeginning, tweaks]);
  useEffect(() => {
    if (!isBlank) setBeginning(false);
  }, [isBlank]);
  if (isBeginning && isBlank) return <Loading label="Drafting your plan" />;

  const { beds, unplaced, staying, leftOut, already } = drafted.draft;
  const isDrafted = beds.some(({ placements }) => placements.length > 0);
  const hasCrops =
    isDrafted || [unplaced, staying, leftOut, already].some((some) => some.length > 0);
  if (!hasCrops && !input.items.some(({ seasonYear }) => seasonYear === input.season)) {
    const { season } = input;
    return (
      <EmptyState
        icon={ClipboardList}
        title={`Nothing on your list for ${season} yet`}
        action={<Button onClick={() => navigate(pathToChoose(season))}>Choose crops</Button>}
      >
        Say what you want to grow, and this finds a place and a time for each.
      </EmptyState>
    );
  }
  if (beds.length === 0) {
    return (
      <EmptyState
        icon={SquareDashed}
        title="No bed to plan for yet"
        action={<Button onClick={() => navigate(PLOT)}>Go to the plot</Button>}
      >
        Draw your beds first. Those that are kept for trees, seedlings or crops that stay are left
        as they are.
      </EmptyState>
    );
  }
  return <Draft drafted={drafted} tweaks={tweaks} />;
}

const partId = (bedId: string) => `draft-${bedId}`;
const FREE = partId('free');
const TOP = partId('top');

function goToPart(bedId: string) {
  const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const part = document.getElementById(partId(bedId)) ?? document.getElementById(FREE);
  part?.scrollIntoView({ behavior: isStill ? 'auto' : 'smooth' });
}

function Draft({ drafted, tweaks }: { drafted: Drafted; tweaks: Tweaks }) {
  const { draft, input, names } = drafted;
  const { beds, unplaced, staying, leftOut, already } = draft;
  const { season } = input;
  const navigate = useNavigate();
  const [openId, setOpenId] = useState<string | null>(null);
  const [isSaving, saveOnce, letAgain] = useSaving();

  const all = beds.flatMap(({ placements }) => placements);
  const waiting = unplaced.filter(({ why }) => why === 'untried');
  const spare = useMemo(() => spareGround(input, draft, season), [input, draft, season]);
  // Nothing is in these all season, and nothing would have the time to grow there either.
  const free = beds.filter(
    ({ bed, placements, standing }) =>
      placements.length + standing.length === 0 && !spare.some((gap) => gap.bed.id === bed.id),
  );
  const again = (work: () => Promise<unknown>) => saveOnce(() => work().finally(letAgain));

  const takeAll = () =>
    saveOnce(async () => {
      const isUsed = await tweaks.use(all, `Your plan for ${season}`);
      // The page then says what comes next, from the top.
      if (isUsed) document.getElementById(TOP)?.scrollIntoView();
      letAgain();
    });
  const isDrafted = all.length > 0;
  const isPlanned =
    already.length > 0 ||
    input.records.plantings.some(({ growItemId }) =>
      input.items.some(({ id, seasonYear }) => id === growItemId && seasonYear === season),
    );
  const canUse = isDrafted && !isSaving;
  return (
    <>
      <Split
        stays="first"
        first={
          <>
            <p id={TOP} className="scroll-mt-24">
              {isDrafted || unplaced.length > 0 || !isPlanned
                ? summaryWords(draft)
                : doneWords(season, leftOut.length + staying.length === 0)}
            </p>
            <DraftPicture drafted={drafted} onPickBed={goToPart} />
            <p>
              {isDrafted &&
                'A dashed name or picture is only in this draft. One with a solid line is in your plan already. '}
              Tap a bed to read about it.
            </p>
            {isDrafted ? (
              <>
                <Choice words="Puts these crops in your plan, with dates and jobs. You can undo it.">
                  <Button block disabled={!canUse} onClick={takeAll}>
                    Use this plan
                  </Button>
                </Choice>
                <Choice words="The same crops in other beds. Those that you locked stay where they are.">
                  <Button
                    block
                    variant="secondary"
                    disabled={!canUse}
                    onClick={() => again(tweaks.tryAnother)}
                  >
                    Try other beds
                  </Button>
                </Choice>
              </>
            ) : (
              <>
                <Choice words="Drag a crop to another bed, or tap it to change it.">
                  <Button block onClick={() => navigate(pathToSketch(season))}>
                    See it on the plot
                  </Button>
                </Choice>
                <Reopen drafted={drafted} tweaks={tweaks} isSaving={isSaving} again={again} />
              </>
            )}
            <More label="More ways to change it">
              <div className="flex flex-col gap-4">
                <Choice words="Add crops, take some off, or change how many.">
                  <Button block variant="secondary" onClick={() => navigate(pathToChoose(season))}>
                    Change what you grow
                  </Button>
                </Choice>
                <Choice words="Forgets the places so far, apart from the locked ones, and finds new ones.">
                  <Button
                    block
                    variant="secondary"
                    disabled={isSaving}
                    onClick={() => again(tweaks.draftAll)}
                  >
                    Draft again from the start
                  </Button>
                </Choice>
                {isDrafted && (
                  <Reopen drafted={drafted} tweaks={tweaks} isSaving={isSaving} again={again} />
                )}
              </div>
            </More>
          </>
        }
        second={
          <>
            {!isDrafted && <SeedForDraft drafted={drafted} />}
            {unplaced.length > 0 && (
              <Card title="No place yet">
                <List label="No place yet">
                  {unplaced.map((one) => (
                    <CropRow
                      key={one.item.id}
                      wish={one}
                      detail={whyWords(one, names)}
                      onSelect={() => setOpenId(one.item.id)}
                    />
                  ))}
                </List>
                {waiting.length > 0 && (
                  <Button
                    block
                    className="mt-3"
                    disabled={isSaving}
                    onClick={() =>
                      again(() => tweaks.findPlaces(waiting.map(({ item }) => item.id)))
                    }
                  >
                    {waiting.length === 1
                      ? 'Find a place for it'
                      : `Find places for ${waiting.length}`}
                  </Button>
                )}
              </Card>
            )}

            {beds
              .filter(({ placements, standing }) => placements.length + standing.length > 0)
              .map((one) => (
                <BedPart
                  key={one.bed.id}
                  part={one}
                  drafted={drafted}
                  isSaving={isSaving}
                  onOpen={setOpenId}
                  onUse={() =>
                    again(() =>
                      tweaks.use(one.placements, `${one.bed.name}: planned for ${season}`),
                    )
                  }
                />
              ))}
            {free.length > 0 && (
              <div id={FREE} className="scroll-mt-4">
                <Card title="Still free">
                  <p>
                    Nothing is drafted for{' '}
                    {listOf(
                      free.map(({ bed }) => bed.name),
                      'or',
                    )}
                    .
                  </p>
                </Card>
              </div>
            )}
            <div id={free.length > 0 ? undefined : FREE} className="scroll-mt-4">
              <SpareGround
                spare={spare}
                drafted={drafted}
                tweaks={tweaks}
                isSaving={isSaving}
                again={again}
              />
            </div>
            {isDrafted && <SeedForDraft drafted={drafted} />}

            {already.length > 0 && (
              <Card title="In a bed already">
                <p className="mb-2">So the draft has no second lot of them.</p>
                <List label="In a bed already">
                  {already.map((wish) => (
                    <CropRow
                      key={wish.item.id}
                      wish={wish}
                      detail={`In ${wish.bed.name} for ${season}`}
                      action={
                        <Button
                          variant="secondary"
                          disabled={isSaving}
                          aria-label={`Draft more: ${wish.crop.name}`}
                          onClick={() => again(() => tweaks.draftMore(wish))}
                        >
                          Draft more
                        </Button>
                      }
                    />
                  ))}
                </List>
              </Card>
            )}
            {staying.length > 0 && (
              <Card title="These stay for years">
                <p className="mb-2">So the bed is yours to choose.</p>
                <List label="These stay for years">
                  {staying.map((wish) => (
                    <CropRow
                      key={wish.item.id}
                      wish={wish}
                      detail="Choose a bed"
                      onSelect={() => navigate(pathToBeds(wish.crop.id, wish.item.id))}
                    />
                  ))}
                </List>
              </Card>
            )}
            {leftOut.length > 0 && (
              <Card title={`Left out for ${season}`}>
                <List label={`Left out for ${season}`}>
                  {leftOut.map((wish) => (
                    <CropRow
                      key={wish.item.id}
                      wish={wish}
                      detail={amountWords(wish.crop, wish.item, input.records.plot.household)}
                      action={
                        <Button
                          variant="secondary"
                          disabled={isSaving}
                          aria-label={`Put back: ${wish.crop.name}`}
                          onClick={() => again(() => tweaks.putBack(wish))}
                        >
                          Put back
                        </Button>
                      }
                    />
                  ))}
                </List>
              </Card>
            )}

            {isDrafted && (
              <Card title="Happy with it?">
                <p>
                  It turns into plans with dates and jobs, and you can still move them on the plot.
                  One Undo takes it all back.
                </p>
                <Button block className="mt-3" disabled={!canUse} onClick={takeAll}>
                  Use all of it
                </Button>
              </Card>
            )}
          </>
        }
      />
      <CropSheet
        drafted={drafted}
        tweaks={tweaks}
        itemId={openId}
        onClose={() => setOpenId(null)}
      />
    </>
  );
}

/** For a plan that is in use, as long as there are crops in it that nobody has sown or planted. */
function Reopen({
  drafted,
  tweaks,
  isSaving,
  again,
}: {
  drafted: Drafted;
  tweaks: Tweaks;
  isSaving: boolean;
  again: (work: () => Promise<unknown>) => void;
}) {
  const { plans, stays } = useMemo(() => reopened(drafted.input), [drafted.input]);
  const { length } = plans;
  if (length === 0) return null;
  const which = length === 1 ? 'the crop that is' : `the ${length} crops that are`;
  return (
    <Choice
      words={[
        `Takes ${which} planned but not started out of your plan and into this draft, to find new places and dates.`,
        'Note what you have sown first, because that stays.',
        ...(stays.length > 0
          ? [`So ${stays.length > 1 ? 'do' : 'does'} the ${listOf(stays.map(cropNoun), 'and')}.`]
          : []),
        'You can undo it.',
      ].join(' ')}
    >
      <Button block variant="secondary" disabled={isSaving} onClick={() => again(tweaks.reopen)}>
        Rearrange what isn’t started
      </Button>
    </Choice>
  );
}

/** A button with what it does under it. */
const Choice = ({ words, children }: { words: string; children: ReactNode }) => (
  <div className="flex flex-col gap-1">
    {children}
    <p className="text-small">{words}</p>
  </div>
);

function CropRow({
  wish: { item, crop, variety },
  ...row
}: { wish: Wanted | Unplaced } & Pick<
  Parameters<typeof ListRow>[0],
  'detail' | 'action' | 'aside' | 'onSelect'
>) {
  return (
    <ListRow
      picture={<CropTile crop={crop} />}
      title={titleOf(crop, varietyNameOf(item, variety))}
      {...row}
    />
  );
}

/** What is in a bed, and what the draft has for it, in the order in which it goes in. */
function BedPart({
  part: { bed, placements, standing, isUnrecorded },
  drafted: { input, names, passedOver },
  isSaving,
  onOpen,
  onUse,
}: {
  part: BedDraft;
  drafted: Drafted;
  isSaving: boolean;
  onOpen: (itemId: string) => void;
  onUse: () => void;
}) {
  const navigate = useNavigate();
  // It takes every other bed to know what suits a crop better, so the page is there first.
  const isDrawn = useDeferredValue(true, false);
  return (
    <div id={partId(bed.id)} className="scroll-mt-4">
      <Card
        title={bed.name}
        aside={
          placements.length > 0 && (
            <Button
              variant="secondary"
              disabled={isSaving}
              aria-label={`Use this bed: ${bed.name}`}
              onClick={onUse}
            >
              Use this bed
            </Button>
          )
        }
      >
        <List label={bed.name}>
          {inOne(standing).map((one) => (
            <StandingRow key={one.crop.id} standing={one} today={input.today} />
          ))}
          {placements.map((placement) => (
            <PlacementRow
              key={placement.item.id}
              placement={placement}
              passed={isDrawn ? passedOver(placement.item.id) : null}
              names={names}
              onSelect={() => onOpen(placement.item.id)}
            />
          ))}
        </List>
        {isUnrecorded && placements.length > 0 && (
          <div className="mt-2 flex flex-col items-start">
            <p className="text-small">
              Nobody has noted what grew here before, so its rotation can’t be checked.
            </p>
            <Button variant="quiet" className="-ml-4" onClick={() => navigate(pathToBed(bed.id))}>
              Add what grew here
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}

function PlacementRow({
  placement,
  passed,
  names,
  onSelect,
}: {
  placement: Placement;
  passed: PassedOver | null;
  names: Drafted['names'];
  onSelect: () => void;
}) {
  const reasons = reasonsOf({ ...placement, passed }, names, 2);
  return (
    <CropRow
      wish={placement}
      detail={
        <>
          <BedReasons choice={{ ...reasons, roomWords: placeWords(placement) }} />
          {placement.place.kept && (
            <span className="mt-1 flex items-center gap-1.5 font-semibold text-ink">
              <Lock aria-hidden className="size-4" />
              Kept here
            </span>
          )}
        </>
      }
      onSelect={onSelect}
    />
  );
}

function StandingRow({ standing, today }: { standing: Standing; today: ISODate }) {
  const navigate = useNavigate();
  const { crop, plantingId } = standing;
  return (
    <ListRow
      picture={<CropTile crop={crop} />}
      title={crop.name}
      detail={standingWords(standing, today)}
      onSelect={() => navigate(pathToPlanting(plantingId))}
    />
  );
}

/** Several plantings of a crop in a bed are one row, from the first of them to the last. */
function inOne(standing: readonly Standing[]): Standing[] {
  const all = standing.toSorted((a, b) => a.from.localeCompare(b.from));
  const crops = [...new Set(all.map(({ crop }) => crop.id))];
  return crops.flatMap((cropId) => {
    const some = all.filter(({ crop }) => crop.id === cropId);
    const [first] = some;
    const until = some
      .map((one) => one.until)
      .sort()
      .at(-1);
    return first && until ? { ...first, until } : [];
  });
}
