import { ClipboardList, SquareDashed } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Screen, useIsComputer, useSaving, useToday } from '@/app/shell';
import { CropTile } from '@/art';
import { amountWords, varietyNameOf } from '@/domain/grow-list/words';
import { listOf } from '@/domain/reasons';
import { seasonAfter } from '@/domain/rotation';
import { cropNoun, titleOf } from '@/domain/schedule';
import { reopened, spareGround, type Unplaced, type Wanted } from '@/domain/suggest';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { More } from '@/ui/More';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { Split } from '@/ui/Split';
import { BedMonths, OpenBed, useDayIn, useZoom, ZoomChoice } from '../beds/BedMonths';
import { useTimelineInput } from '../timeline/TimelineView';
import { CropSheet } from './CropSheet';
import { DraftPicture } from './DraftPicture';
import { type Drafted, useDraft } from './data';
import { HelpersCard } from './Helpers';
import { PLOT, pathToBeds, pathToChoose, pathToSketch, YEAR } from './paths';
import { SeedForDraft } from './SeedForDraft';
import { SpareGround } from './SpareGround';
import { type Tweaks, tweaksOf } from './tweaks';
import { doneWords, summaryWords, whyWords } from './words';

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

const TOP = 'draft-top';

function Draft({ drafted, tweaks }: { drafted: Drafted; tweaks: Tweaks }) {
  const { draft, input, names } = drafted;
  const { beds, unplaced, staying, leftOut, already } = draft;
  const { season } = input;
  const navigate = useNavigate();
  const isComputer = useIsComputer();
  const timeline = useTimelineInput();
  const [zoom, setZoom] = useZoom();
  const [date, setDate] = useDayIn(season, input.today);
  const [isOnPlot, setOnPlot] = useState(false);
  const [bedId, setBedId] = useState<string | null>(null);
  // My year leads to a crop of the draft.
  const [params, setParams] = useSearchParams();
  const [openId, setOpenId] = useState<string | null>(params.get('crop'));
  const [isSaving, saveOnce, letAgain] = useSaving();

  const all = beds.flatMap(({ placements }) => placements);
  const waiting = unplaced.filter(({ why }) => why === 'untried');
  const spare = useMemo(() => spareGround(input, draft, season), [input, draft, season]);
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
  const picture = (
    <DraftPicture drafted={drafted} date={date} onDate={setDate} onPickBed={setBedId} />
  );
  const months = timeline ? (
    <BedMonths
      input={timeline}
      year={season}
      drafted={drafted}
      spare={spare}
      zoom={zoom}
      date={date}
      onDate={setDate}
      onBed={setBedId}
    />
  ) : (
    <Loading label="Drawing the year" />
  );
  const zooms = <ZoomChoice zoom={zoom} onChange={setZoom} />;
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
            {isComputer ? (
              picture
            ) : (
              <>
                <SegmentedControl
                  label="Show"
                  value={isOnPlot ? 'plot' : 'months'}
                  options={[
                    { value: 'months', label: 'By bed' },
                    { value: 'plot', label: 'On the plot' },
                  ]}
                  onChange={(show) => setOnPlot(show === 'plot')}
                />
                {!isOnPlot && zooms}
                {isOnPlot ? picture : months}
              </>
            )}
            <p>Tap a bed to read why each crop is there, and to change it.</p>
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
            {isComputer && (
              <>
                {zooms}
                {months}
              </>
            )}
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

            <HelpersCard drafted={drafted} />
            <SpareGround
              spare={spare}
              drafted={drafted}
              tweaks={tweaks}
              isSaving={isSaving}
              again={again}
            />
            {isDrafted && <SeedForDraft drafted={drafted} isShort />}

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
          </>
        }
      />
      <CropSheet
        drafted={drafted}
        tweaks={tweaks}
        itemId={openId}
        onClose={() => {
          setOpenId(null);
          if (!params.has('crop')) return;
          params.delete('crop');
          setParams(params, { replace: true });
        }}
      />
      {timeline && (
        <OpenBed
          input={timeline}
          year={season}
          drafted={drafted}
          spare={spare}
          bedId={bedId}
          onClose={() => setBedId(null)}
          onCrop={setOpenId}
          onUse={(placements, name) =>
            again(() => tweaks.use(placements, `${name}: planned for ${season}`))
          }
          isSaving={isSaving}
        />
      )}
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
