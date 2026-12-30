import { CalendarRange, SquareDashed } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useExtensions, useIsComputer, useToday } from '@/app/shell';
import { seasonAfter } from '@/domain/rotation';
import { type Gap, spareGround } from '@/domain/suggest';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { Split } from '@/ui/Split';
import { BedMonths, OpenBed, useDayIn, useZoom, ZoomChoice } from './beds/BedMonths';
import { DraftPicture } from './draft/DraftPicture';
import { type Drafted, useDraft } from './draft/data';
import { HelpersCard } from './draft/Helpers';
import { PLOT, pathToChoose, pathToDraft, pathToDrafted, pathToSketch } from './draft/paths';
import { type TimelineInput, timelineOf, yearsOf } from './timeline/model';
import { CropsOfYear, useTimelineInput } from './timeline/TimelineView';
import { nextWords, stageOf, type YearStage, yearWords } from './year';

const NOTHING: readonly Gap[] = [];

/** A bed whose sheet is open, and the year that it is about. */
interface OpenedBed {
  bedId: string;
  year: number;
}

type Show = 'bed' | 'crop' | 'plot';

/**
 * The year to plan for: how far it has got with one button to go on, and then the whole year bed by
 * bed. On a computer the plot stands beside that, and elsewhere it takes its place when asked for.
 */
export function YearView() {
  const isComputer = useIsComputer();
  const today = useToday();
  const season = seasonAfter(today);
  const drafted = useDraft(season);
  const input = useTimelineInput();
  const [date, setDate] = useDayIn(season, today);
  // The picture is of the season to plan for, whatever year the calendar shows.
  const [open, setOpen] = useState<OpenedBed | null>(null);
  const picture = drafted && hasPlan(drafted, season) && (
    <DraftPicture
      drafted={drafted}
      date={date}
      onDate={setDate}
      onPickBed={(bedId) => setOpen({ bedId, year: season })}
    />
  );
  const links = <Links season={season} />;
  return (
    <Split
      share="second"
      stays="first"
      first={
        <>
          <Season season={season} drafted={drafted} picture={isComputer && picture} />
          {isComputer && links}
        </>
      }
      second={
        <>
          {input ? (
            <Years
              input={input}
              season={season}
              drafted={drafted}
              picture={!isComputer && picture}
              date={date}
              onDate={setDate}
              open={open}
              onOpen={setOpen}
            />
          ) : (
            <Loading label="Drawing the year" />
          )}
          {drafted && <HelpersCard drafted={drafted} />}
          {!isComputer && links}
        </>
      }
    />
  );
}

const hasPlan = (drafted: Drafted, season: number) =>
  ['drafted', 'planned'].includes(stageOf(drafted, season).stage);

function Links({ season }: { season: number }) {
  const navigate = useNavigate();
  const pages = useExtensions('planViews').filter(({ under }) => under === 'year');
  return (
    <Card>
      <List label="More about the year">
        {pages.map(({ id, label, detail }) => (
          <ListRow
            key={id}
            title={label}
            detail={detail}
            onSelect={() => navigate(`/plan/${id}`)}
          />
        ))}
        <ListRow
          title="Move crops on the plot"
          detail="Drag them from bed to bed, and add more"
          onSelect={() => navigate(pathToSketch(season))}
        />
      </List>
    </Card>
  );
}

/** Any year on record or planned: bed by bed, crop by crop, or on the plot. */
function Years({
  input,
  season,
  drafted,
  picture,
  date,
  onDate,
  open,
  onOpen,
}: {
  input: TimelineInput;
  season: number;
  drafted: Drafted | undefined;
  /** The plot in the season to plan for, where it has no place beside this. */
  picture: ReactNode;
  date: string;
  onDate: (date: string) => void;
  open: OpenedBed | null;
  onOpen: (bed: OpenedBed | null) => void;
}) {
  const { today } = input;
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [zoom, setZoom] = useZoom();
  const years = yearsOf(input, season);
  const asked = Number(params.get('year'));
  const year = years.includes(asked) ? asked : season;
  const isSeason = year === season;
  const by = params.get('by');
  const show: Show = by === 'crop' || (by === 'plot' && isSeason && picture) ? by : 'bed';
  const [otherDate, setOtherDate] = useDayIn(year, today);
  const timeline = useMemo(() => timelineOf(input, year), [input, year]);
  const free = useMemo(
    () => (drafted ? spareGround(drafted.input, drafted.draft, season) : NOTHING),
    [drafted, season],
  );
  /** What there is to know of a year besides its timeline. */
  const about = (some: number) =>
    some === season ? { drafted, spare: free } : { drafted: undefined, spare: NOTHING };
  // While the sheet slides away it is still about that year.
  const [sheetYear, setSheetYear] = useState(year);
  if (open && open.year !== sheetYear) setSheetYear(open.year);
  const choose = (key: string, value: string) => {
    params.set(key, value);
    setParams(params, { replace: true });
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 computer:flex-row computer:*:flex-1">
        <SegmentedControl<Show>
          label="Show"
          value={show}
          options={[
            { value: 'bed', label: 'By bed' },
            { value: 'crop', label: 'By crop' },
            ...(picture && isSeason ? [{ value: 'plot' as const, label: 'On the plot' }] : []),
          ]}
          onChange={(value) => choose('by', value)}
        />
        <div className="flex gap-3 *:min-w-0">
          <SegmentedControl
            label="Year"
            value={String(year)}
            options={years.map((one) => ({ value: String(one), label: String(one) }))}
            onChange={(one) => choose('year', one)}
          />
          {show === 'bed' && (
            <div className="min-w-fit flex-1">
              <ZoomChoice zoom={zoom} onChange={setZoom} />
            </div>
          )}
        </div>
      </div>
      {show === 'plot' && picture}
      {show === 'crop' &&
        (timeline.groups.length > 0 ? (
          <CropsOfYear timeline={timeline} year={year} today={today} />
        ) : (
          <EmptyState
            icon={CalendarRange}
            title={
              year < season ? `Nothing on record for ${year}` : `Nothing planned for ${year} yet`
            }
          >
            What grows in the year shows here, with when it is ready.
          </EmptyState>
        ))}
      {show === 'bed' && (input.beds.length > 0 || timeline.groups.length > 0) && (
        <BedMonths
          input={input}
          timeline={timeline}
          year={year}
          {...about(year)}
          zoom={zoom}
          date={isSeason ? date : otherDate}
          onDate={isSeason ? onDate : setOtherDate}
          onBed={(bedId) => onOpen({ bedId, year })}
        />
      )}
      <OpenBed
        input={input}
        year={sheetYear}
        {...about(sheetYear)}
        bedId={open?.bedId ?? null}
        onClose={() => onOpen(null)}
        onCrop={(itemId) => navigate(pathToDrafted(season, itemId))}
      />
    </div>
  );
}

const BUTTONS: Record<Exclude<YearStage, 'planned'>, string> = {
  empty: 'Draft my plan',
  aside: 'Open my draft',
  listed: 'Draft my plan',
  drafted: 'Open my draft',
};

/** How far the plan has got, and the button for whatever comes next. */
function Season({
  season,
  drafted,
  picture,
}: {
  season: number;
  drafted: Drafted | undefined;
  picture: ReactNode;
}) {
  const navigate = useNavigate();
  if (!drafted) return <Loading />;
  if (drafted.input.records.beds.length === 0) {
    return (
      <EmptyState
        icon={SquareDashed}
        title="No beds yet"
        action={<Button onClick={() => navigate(PLOT)}>Go to the plot</Button>}
      >
        Draw your beds first. Then this plans what goes in them.
      </EmptyState>
    );
  }
  const soFar = stageOf(drafted, season);
  const { stage } = soFar;
  const paths: Record<YearStage, string> = {
    empty: pathToChoose(season),
    aside: pathToDraft(season),
    listed: pathToDraft(season),
    drafted: pathToDraft(season),
    planned: pathToDraft(season),
  };
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-heading">Your plan for {season}</h2>
      <p>{yearWords(soFar, season)}</p>
      {picture}
      <Button block onClick={() => navigate(paths[stage])}>
        {stage === 'planned' ? nextWords(soFar) : BUTTONS[stage]}
      </Button>
    </section>
  );
}
