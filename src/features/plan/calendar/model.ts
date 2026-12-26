/** What a month is for: the jobs of the plan, what there is to pick, and what else can be started. */
import { addDays, monthOf, yearOf } from '@/domain/dates';
import { type Foreseen, windowWords } from '@/domain/forecast';
import { outlookFor } from '@/domain/grow-list';
import { formatDay, formatRange, small } from '@/domain/reasons/format';
import {
  bestWays,
  type CropChoice,
  expectationOf,
  firstStage,
  isPerennial,
  isSeasonTooShort,
  lastStartDate,
  methodOf,
  otherWays,
  stageWords,
  startWindow,
  titleOf,
} from '@/domain/schedule';
import { cropFrom, isOfUse, packetsIn } from '@/domain/seeds';
import type {
  Bed,
  Crop,
  CropMethod,
  DateWindow,
  FrostDates,
  GrowItem,
  ISODate,
  SeedPacket,
  Variety,
} from '@/domain/types';
import { type TimelineInput, timelineOf } from '../timeline/model';

export interface CalendarInput extends TimelineInput {
  crops: readonly Crop[];
  varietyOf: (cropId: string, varietyId: string | undefined) => Variety | undefined;
  items: readonly GrowItem[];
  packets: readonly SeedPacket[];
  frost: FrostDates;
}

export interface CalendarRow {
  key: string;
  kind: 'planting' | 'tree' | 'crop';
  id: string;
  crop: Crop;
  title: string;
  aside: string | undefined;
  words: string;
}

export interface Job extends CalendarRow {
  stage: Start;
}

type Growing = Pick<CropChoice, 'crop' | 'variety'>;
type Start = 'sowIndoors' | 'sowDirect' | 'plantOut';

/** Why a crop is one of the owner's: the first of these that is true. */
type Mine = 'list' | 'box' | 'plan' | 'grown';

export interface Choice extends CalendarRow {
  start: Start;
  mine: Mine | null;
}

/** The month that comes next with this number, the one that it is now included. */
export function monthAhead(month: number, today: ISODate): DateWindow {
  const year = yearOf(today) + (month < monthOf(today) ? 1 : 0);
  const from = `${year}-${String(month).padStart(2, '0')}-01`;
  return { from, to: addDays(`${addDays(from, 32).slice(0, 8)}01`, -1) };
}

const overlaps = (a: DateWindow, b: DateWindow): boolean => a.from <= b.to && b.from <= a.to;

const STARTS: readonly Start[] = ['sowIndoors', 'sowDirect', 'plantOut'];
const bedNameOf = (beds: readonly Bed[], id: string | null | undefined): string | undefined =>
  beds.find((bed) => bed.id === id)?.name;

/** A job that is late is one for this month. */
const whenDue = ({ from, to }: DateWindow, today: ISODate): DateWindow => ({
  from,
  to: to < today ? today : to,
});

function jobsOf({ planting, ctx }: Foreseen, input: CalendarInput, month: DateWindow) {
  const { crop, variety, today } = ctx;
  const e = expectationOf(planting, ctx);
  if (e.lapsed || planting.failed || planting.actual.clear) return [];
  return STARTS.flatMap((stage): (Job & { from: ISODate })[] => {
    const at = e.get(stage);
    if (!at || at.state === 'done' || at.state === 'skipped') return [];
    if (!overlaps(whenDue(at.due, today), month)) return [];
    const { todo } = stageWords(stage, crop, methodOf(crop, planting.methodId));
    const when = windowWords(stage, at.due, today);
    return [
      {
        key: `${planting.id} ${stage}`,
        kind: 'planting',
        id: planting.id,
        crop,
        title: titleOf(crop, variety?.name ?? planting.varietyName),
        aside: bedNameOf(input.beds, planting.bedId),
        words: at.due.to < today ? `${todo} soon. It was planned for ${when}.` : `${todo} ${when}.`,
        stage,
        from: at.due.from,
      },
    ];
  });
}

/** What the plan has to sow, plant and plant out in a month, soonest first. */
export const jobsIn = (input: CalendarInput, month: DateWindow): Job[] =>
  input.forecasts.plantings
    .flatMap((one) => jobsOf(one, input, month))
    .sort((a, b) => a.from.localeCompare(b.from) || a.title.localeCompare(b.title));

/** What there is to pick, by the bars of the timeline, so that both always have the same crops. */
export function readyIn(input: CalendarInput, month: DateWindow): CalendarRow[] {
  const rows = timelineOf(input, yearOf(month.from)).groups.flatMap(({ bed, rows }) =>
    rows.flatMap((row): CalendarRow[] => {
      const harvests = row.spans.filter(({ look }) => look === 'harvest');
      // The harvest that was planned says nothing where there is a real one.
      const real = harvests.filter(({ isPlanned }) => !isPlanned);
      const found = (real.length > 0 ? real : harvests).find(({ from, to }) =>
        overlaps({ from: from ?? '', to: to ?? '9999' }, month),
      );
      if (!found?.from || !found.to || found.to < input.today) return [];
      const { kind, id, crop, title } = row;
      const span = formatRange({ from: found.from, to: found.to }, { about: true });
      const ahead = found.isPlanned && kind === 'planting' ? 'Planned to be ready' : 'Ready';
      // What it says of today is no answer to what there is in another month.
      const isNow = month.from <= input.today && !found.isPlanned;
      const words = isNow ? row.words : `${ahead} ${span}.`;
      return [{ key: id, kind, id, crop, title, aside: bed?.name, words }];
    }),
  );
  return rows.sort(byTitle);
}

interface Opening {
  words: string;
  /** The best time for it is over. */
  isLate: boolean;
}

/** When a crop can be started in a way in a month, or null. Its page and the seed box say the same. */
function openingIn(choice: CropChoice, month: DateWindow, { frost, today }: CalendarInput) {
  const isNow = month.from < today;
  const open = { from: isNow ? today : month.from, to: month.to };
  const year = yearOf(month.from);
  for (const opens of [year - 1, year]) {
    if (isSeasonTooShort(choice, frost, opens)) continue;
    const best = startWindow(choice, frost, opens);
    const last = lastStartDate(choice, frost, opens);
    if (!overlaps({ from: best.from, to: last }, open)) continue;
    const isLate = best.to < open.from;
    const words = isLate
      ? `Late, but worth doing until ${formatDay(last)}.`
      : `Best ${formatRange(best, { about: true })}.`;
    return { words, isLate } satisfies Opening;
  }
  return null;
}

/** A row for each way of starting it, by the first way of growing that is in its best time. */
function choicesOf(
  { crop, variety }: Growing,
  ways: readonly CropMethod[],
  mine: Mine | null,
  month: DateWindow,
  input: CalendarInput,
): Choice[] {
  return STARTS.flatMap((start) => {
    const same = ways
      .filter((method) => firstStage(method) === start)
      .flatMap((method) => openingIn({ crop, variety, method }, month, input) ?? []);
    const found = same.find((one) => !one.isLate) ?? same[0];
    if (!found) return [];
    const title = titleOf(crop, variety?.name);
    const key = `${title} ${start}`;
    return [
      { key, kind: 'crop', id: crop.id, crop, title, aside: undefined, start, mine, ...found },
    ];
  });
}

const byTitle = (a: CalendarRow, b: CalendarRow) => a.title.localeCompare(b.title);

type Named = Pick<Choice, 'title' | 'start'>;

/** What waits on the grow list for a bed, at the time and in the way that it is wanted. */
function listedIn(input: CalendarInput, month: DateWindow): Choice[] {
  const { items, forecasts, cropOf, varietyOf, frost, today } = input;
  const planted = new Set(forecasts.plantings.map(({ planting }) => planting.growItemId));
  return items.flatMap((item): Choice[] => {
    const crop = cropOf(item.cropId);
    if (!crop || planted.has(item.id) || item.seasonYear < yearOf(today)) return [];
    const variety = varietyOf(crop.id, item.varietyId);
    const next = outlookFor({ crop, variety }, item, frost, today);
    const { method, start, words, seasonYear } = next;
    // Its season has gone by without it.
    if (seasonYear > item.seasonYear) return [];
    if (!item.start || next.isPast) {
      // Nobody has said when, so any time will do from its first chance on.
      const ways = item.methodId ? [method] : bestWays({ crop, variety });
      return start.from > month.to
        ? []
        : choicesOf({ crop, variety }, ways, 'list', month, input).map((row) => ({
            ...row,
            key: `${item.id} ${row.start}`,
          }));
    }
    if (!overlaps(start, month)) return [];
    return [
      {
        ...{ key: item.id, kind: 'crop', id: crop.id, crop, aside: undefined },
        ...{ title: titleOf(crop, variety?.name ?? item.varietyName), words: `${words}.` },
        ...{ start: firstStage(method), mine: 'list' },
      },
    ];
  });
}

/** What can be started from the seed box: each variety in its own ways, and old sets not at all. */
function boxedIn(input: CalendarInput, month: DateWindow): Choice[] {
  const { packets, cropOf, varietyOf, frost, today } = input;
  const seen = new Set<string>();
  return packetsIn({ packets, crops: cropOf, frost, today })
    .filter(isOfUse)
    .flatMap((packet): Choice[] => {
      const { crop, varietyId } = packet;
      const variety = varietyOf(crop.id, varietyId);
      const ways = bestWays({ crop: cropFrom(packet), variety });
      return choicesOf({ crop, variety }, ways, 'box', month, input);
    })
    .filter(({ key }) => !seen.has(key) && seen.add(key));
}

/** What has been started before, or is planned: to sow again. What stands for years is not. */
function grownIn(input: CalendarInput, month: DateWindow): Choice[] {
  const { forecasts, today } = input;
  const found = new Map<string, { crop: Crop; ways: Set<CropMethod>; mine: Mine }>();
  for (const { planting, ctx } of forecasts.plantings) {
    const { crop, variety } = ctx;
    const isPlanned = Object.keys(planting.actual).length === 0;
    if (planting.failed || (isPerennial(crop) && !planting.actual.clear)) continue;
    // A plan of years ago that came to nothing.
    if (isPlanned && (planting.seasonYear < yearOf(today) || expectationOf(planting, ctx).lapsed)) {
      continue;
    }
    const known = found.get(crop.id) ?? { crop, ways: new Set(), mine: 'grown' };
    if (isPlanned) known.mine = 'plan';
    for (const way of bestWays({ crop, variety })) known.ways.add(way);
    found.set(crop.id, known);
  }
  return [...found.values()].flatMap(({ crop, ways, mine }) =>
    choicesOf({ crop, variety: undefined }, [...ways], mine, month, input),
  );
}

/**
 * The owner's crops that are worth starting in a month, beside what the plan starts then: what is on
 * the grow list, what is in the seed box, and what has been grown or planned before.
 */
export function yoursIn(input: CalendarInput, month: DateWindow): Choice[] {
  const jobs = jobsIn(input, month).map(({ crop, title, stage }) => ({
    id: crop.id,
    title,
    start: stage,
  }));
  const isSame = (a: Named, b: Named) => a.start === b.start && a.title === b.title;
  const listed = listedIn(input, month);
  const boxed = boxedIn(input, month).filter(
    (row) => ![...jobs, ...listed].some((o) => isSame(o, row)),
  );
  // One of a crop is enough to be reminded of it.
  const known = [...jobs, ...listed, ...boxed];
  const grown = grownIn(input, month).filter(
    ({ id, start }) => !known.some((o) => o.id === id && o.start === start),
  );
  const rows = [...listed, ...boxed, ...grown];
  return rows.sort(byTitle);
}

/** Everything in the library that is worth starting in a month, also what suits few varieties. */
export const allIn = (input: CalendarInput, month: DateWindow): Choice[] =>
  input.crops
    .flatMap((crop) => {
      const growing = { crop, variety: undefined };
      const usual = choicesOf(growing, bestWays(growing), null, month, input);
      const some = choicesOf(growing, otherWays(growing), null, month, input)
        .filter(({ start }) => !usual.some((row) => row.start === start))
        .map((row) => ({ ...row, words: `Some varieties: ${small(row.words)}` }));
      return [...usual, ...some];
    })
    .sort(byTitle);

/** The months in which the plan has something to sow or plant. */
export const busyMonths = (input: CalendarInput): number[] =>
  Array.from({ length: 12 }, (_, i) => i + 1).filter(
    (month) => jobsIn(input, monthAhead(month, input.today)).length > 0,
  );
