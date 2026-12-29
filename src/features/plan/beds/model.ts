/** The year of each bed as lanes of bars: what is there at the same time stands under each other. */
import { addDays } from '@/domain/dates';
import { varietyNameOf } from '@/domain/grow-list/words';
import { capital, listOf } from '@/domain/reasons';
import { cropNoun, titleOf } from '@/domain/schedule';
import { FOR_GOOD, type Gap, type Placement } from '@/domain/suggest';
import type { Bed, Crop, DateWindow, ISODate } from '@/domain/types';
import type { Timeline, TimelineRow } from '../timeline/model';

/** What stands in no bed has a row of its own. */
export const ELSEWHERE = 'elsewhere';

export interface BedBar {
  id: string;
  /** Null for ground that is free, and for words. */
  crop: Crop | null;
  /** On the bar. */
  name: string;
  /** In full, with the variety. */
  title: string;
  from: ISODate | null;
  to: ISODate | null;
  isDraft: boolean;
  isGrowing: boolean;
  hasCaution: boolean;
  picks: DateWindow[];
  /** It only names crops that have no time in the bed to draw. */
  isNote?: true;
}

export interface BedYear {
  id: string;
  name: string;
  /** Null for what stands in no bed. */
  bed: Bed | null;
  rows: TimelineRow[];
  placements: Placement[];
  gaps: Gap[];
  lanes: BedBar[][];
}

export interface BedYearsInput {
  timeline: Pick<Timeline, 'groups'>;
  beds: readonly Bed[];
  placements: readonly Placement[];
  gaps: readonly Gap[];
  today: ISODate;
}

/** Dates are rough, so a crop that goes in this soon before the last is out still follows it. */
const TURNOVER_DAYS = 14;
/** The plan counts on ground sooner than the last parsnip has to be lifted, which its bar shows. */
const LINGER_DAYS = 45;

const START = '0000-01-01';
const startOf = ({ from }: Pick<BedBar, 'from'>) => from ?? START;
const endOf = ({ to }: Pick<BedBar, 'to'>) => to ?? FOR_GOOD;

export function bedYears({ timeline, beds, placements, gaps, today }: BedYearsInput): BedYear[] {
  const rowsOf = (bed: Bed | null) =>
    timeline.groups.find((group) => (group.bed?.id ?? null) === (bed?.id ?? null))?.rows ?? [];
  const yearOfBed = (bed: Bed | null): BedYear => {
    const rows = rowsOf(bed);
    const drafted = placements.filter((one) => one.bed.id === bed?.id);
    const free = gaps.filter((gap) => gap.bed.id === bed?.id);
    const bars = inOne([
      ...rows.flatMap((row) => barOf(row, today) ?? []),
      ...drafted.map(draftBar),
    ]);
    return {
      id: bed?.id ?? ELSEWHERE,
      name: bed?.name ?? 'Not in a bed',
      bed,
      rows,
      placements: drafted,
      gaps: free,
      lanes: [
        ...lanesOf([...bars, ...free.map(freeBar)]),
        ...notesOf(rows, bars.length > 0).map((note) => [note]),
      ],
    };
  };
  const elsewhere = yearOfBed(null);
  return [...beds.map(yearOfBed), ...(elsewhere.rows.length > 0 ? [elsewhere] : [])];
}

/** Nothing for what is in pots all year. That is not in the bed. */
function barOf({ id, kind, crop, title, spans }: TimelineRow, today: ISODate): BedBar | null {
  const about = {
    id,
    crop,
    title,
    name: kind === 'tree' ? title : capital(cropNoun(crop)),
    isDraft: false,
    hasCaution: false,
  };
  const harvests = spans.filter(({ look }) => look === 'harvest');
  if (kind === 'tree') {
    return { ...about, from: null, to: null, isGrowing: true, picks: windows(harvests) };
  }
  const ground = spans.find(({ look }) => look === 'ground');
  if (!ground) return null;
  // The harvest that was planned shows only until there is a forecast.
  const real = harvests.filter(({ isPlanned }) => !isPlanned);
  return {
    ...about,
    from: ground.from,
    to: ground.to,
    isGrowing: !ground.isPlanned && (ground.from ?? START) <= today,
    picks: windows(real.length > 0 ? real : harvests),
  };
}

const windows = (spans: readonly { from: ISODate | null; to: ISODate | null }[]): DateWindow[] =>
  spans.flatMap(({ from, to }) => (from && to ? [{ from, to }] : []));

const draftBar = (placement: Placement): BedBar => {
  const { item, crop, variety, from, until, harvest, cons } = placement;
  return {
    id: item.id,
    crop,
    name: capital(cropNoun(crop)),
    title: titleOf(crop, varietyNameOf(item, variety)),
    from,
    to: until === FOR_GOOD ? null : until,
    isDraft: true,
    isGrowing: false,
    hasCaution: cons.length > 0,
    picks: harvest ? [harvest] : [],
  };
};

const words = (id: string, name: string, from: ISODate | null, to: ISODate | null): BedBar => ({
  id,
  crop: null,
  name,
  title: name,
  from,
  to,
  isDraft: false,
  isGrowing: false,
  hasCaution: false,
  picks: [],
});

const freeBar = (gap: Gap): BedBar =>
  words(`free ${gap.from}`, freeWords(gap.share), gap.from, gap.until);

/**
 * The crops without a bar: those still in pots at the end of the year, and those without dates, such
 * as one that failed or of which only the year is known. The sheet says which.
 */
function notesOf(rows: readonly TimelineRow[], isAlso: boolean): BedBar[] {
  const barless = rows.filter(
    ({ kind, spans }) => kind === 'planting' && !spans.some(({ look }) => look === 'ground'),
  );
  const isInPots = ({ spans }: TimelineRow) => spans.some(({ look }) => look === 'raised');
  const note = (id: string, some: readonly TimelineRow[], say: (names: string) => string) => {
    if (some.length === 0) return [];
    const names = listOf([...new Set(some.map(({ crop }) => cropNoun(crop)))], 'and');
    return [{ ...words(id, say(names), null, null), isNote: true as const }];
  };
  return [
    ...note('in pots', barless.filter(isInPots), (names) => `${capital(names)} in pots`),
    ...note(
      'no dates',
      barless.filter((row) => !isInPots(row)),
      (names) => (isAlso ? `Also ${names}` : capital(names)),
    ),
  ];
}

const FRACTIONS: readonly [least: number, sign: string][] = [
  [0.7, '¾'],
  [0.6, '⅔'],
  [0.42, '½'],
  [0.3, '⅓'],
  [0, '¼'],
];

/** 'Free' for all of a bed, or else '½ free', which is short enough for a month or two. */
export const freeWords = (share: number): string =>
  share >= 0.9 ? 'Free' : `${FRACTIONS.find(([least]) => share >= least)?.[1]} free`;

/** Sowings of the same crop that follow each other closely are one bar. */
function inOne(bars: readonly BedBar[]): BedBar[] {
  const made: BedBar[] = [];
  for (const bar of [...bars].sort((a, b) => startOf(a).localeCompare(startOf(b)))) {
    const at = made.findIndex(
      (one) =>
        one.title === bar.title &&
        one.isDraft === bar.isDraft &&
        one.isGrowing === bar.isGrowing &&
        startOf(bar) <= endOf(one),
    );
    const one = made[at];
    if (!one) made.push(bar);
    else {
      const to = one.to === null || bar.to === null || one.to > bar.to ? one.to : bar.to;
      const picks = [...one.picks, ...bar.picks];
      made[at] = { ...one, to, picks, hasCaution: one.hasCaution || bar.hasCaution };
    }
  }
  return made;
}

/** What follows something stands beside it, in the first lane where there is room. */
export function lanesOf(bars: readonly BedBar[]): BedBar[][] {
  const lanes: BedBar[][] = [];
  // The crops first, so that free ground takes what they leave.
  const inOrder = [...bars].sort(
    (a, b) => Number(!a.crop) - Number(!b.crop) || startOf(a).localeCompare(startOf(b)),
  );
  for (const bar of inOrder) {
    const lane = lanes.find((some) =>
      some.every(
        (other) =>
          startOf(bar) >= less(endOf(other), slackAfter(other, bar)) ||
          endOf(bar) <= startOf(other),
      ),
    );
    if (lane) lane.push(bar);
    else lanes.push([bar]);
  }
  return lanes.map((lane) => {
    const made: BedBar[] = [];
    for (const bar of lane.sort((a, b) => startOf(a).localeCompare(startOf(b)))) {
      const last = made.at(-1);
      const isOver = last && endOf(last) > startOf(bar);
      // Between two crops the older one makes way, and ground is free once its crop is out.
      if (isOver && bar.crop) made[made.length - 1] = { ...last, to: bar.from };
      const from = isOver && !bar.crop ? last.to : bar.from;
      if ((from ?? START) < endOf(bar)) made.push({ ...bar, from });
    }
    return made;
  });
}

/** What came into free ground after it was free takes that ground, and does not put it off. */
const slackAfter = (other: BedBar, bar: BedBar): number => {
  if (bar.crop) return TURNOVER_DAYS;
  return startOf(other) < startOf(bar) ? LINGER_DAYS : 0;
};

const less = (day: ISODate, days: number) =>
  day === FOR_GOOD || days === 0 ? day : addDays(day, -days);
