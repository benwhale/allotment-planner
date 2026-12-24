/** Crops on the grow list: when each is started before it has a bed, and which plantings are its. */
import { daysBetween, yearOf } from '../dates';
import { groundSpan, growingSeason, seasonAfter } from '../rotation';
import {
  type CropChoice,
  daysFor,
  firstStage,
  isPerennial,
  isWholeMonth,
  methodFor,
  methodOf,
  nextPlan,
  nextStart,
  type Plan,
  planFrom,
  seasonYearOf,
  startWords,
  usualMethod,
  wantedWords,
} from '../schedule';
import type {
  Crop,
  CropMethod,
  DateWindow,
  FrostDates,
  GrowItem,
  ISODate,
  Planting,
} from '../types';

type Growing = Pick<CropChoice, 'crop' | 'variety'>;

// ── When ─────────────────────────────────────────────────────────────────────

/**
 * The growing season that dates are for, as rotation counts them. Garlic that is planted in October
 * is for the year after, and broccoli that is picked in spring for the year before. A green manure
 * is for the year in which it is sown, so that it comes before the crop that it makes way for. What
 * comes back every year is for the first season that it stands.
 */
export function seasonFor(
  crop: Crop,
  {
    plan,
    actual = {},
    seasonYear,
  }: Pick<Planting, 'plan' | 'seasonYear'> & Partial<Pick<Planting, 'actual'>>,
): number {
  const { from, to } = groundSpan({ plan, actual }, crop);
  if (from && crop.rotationGroup === 'green-manure') return yearOf(from);
  if (from && isPerennial(crop)) return seasonAfter(from);
  return growingSeason({ from, to }, seasonYearOf(plan) ?? seasonYear);
}

export interface Outlook {
  method: CropMethod;
  plan: Plan;
  /** The days for its first stage. */
  start: DateWindow;
  /** 'Sow indoors in March' as it was asked for, or 'Sow indoors from mid Feb' as is best. */
  words: string;
  /** The season that these dates are for. A later one than was wanted means that it is too late. */
  seasonYear: number;
  /** The time that was asked for has gone by, so this is the next good one instead. */
  isPast: boolean;
}

/** How and when a crop on the list would be started, and what follows from that. */
export function outlookFor(
  { crop, variety }: Growing,
  { start: asked, methodId, seasonYear }: Pick<GrowItem, 'start' | 'methodId' | 'seasonYear'>,
  frost: FrostDates,
  today: ISODate,
): Outlook {
  const isPast = asked !== undefined && asked.to < today;
  const seasonOfPlan = (plan: Plan) => seasonFor(crop, { plan, seasonYear });
  if (asked && !isPast) {
    const start = daysFor(asked, today);
    const method = methodId ? methodOf(crop, methodId) : methodFor({ crop, variety }, start, frost);
    const plan = planFrom({ crop, variety, method }, start, frost);
    const words = wantedWords(crop, method, asked, today);
    return { method, plan, start, words, seasonYear: seasonOfPlan(plan), isPast };
  }
  // The next chance, unless that is for an earlier season than the one it is wanted for.
  const chances = [today, `${seasonYear - 1}-09-01`, `${seasonYear}-01-01`]
    .filter((day) => day >= today)
    .map((day) => {
      const method = methodId
        ? methodOf(crop, methodId)
        : usualMethod({ crop, variety }, frost, day);
      const plan = nextPlan({ crop, variety, method }, frost, day);
      return { day, method, plan, seasonYear: seasonOfPlan(plan) };
    });
  type Chance = (typeof chances)[number];
  const best = (chances.find((c) => c.seasonYear >= seasonYear) ?? chances[0]) as Chance;
  const { day, method, plan } = best;
  const next = nextStart({ crop, variety, method }, frost, day);
  const start = plan[firstStage(method)] ?? next.window;
  // What is only wanted for a later season does not start now, even if it could.
  const inTime = day === today ? next : { ...next, isOpen: false, window: start };
  const words = startWords(crop, inTime, today);
  return { method, plan, start, words, seasonYear: best.seasonYear, isPast };
}

/** The season for a crop that goes on the list without a date: that of its next chance. */
export function nextSeason(growing: Growing, frost: FrostDates, today: ISODate): number {
  const method = usualMethod(growing, frost, today);
  const plan = nextPlan({ ...growing, method }, frost, today);
  return seasonFor(growing.crop, { plan, seasonYear: seasonAfter(today) });
}

// ── How much ─────────────────────────────────────────────────────────────────

/** With this many sowings in a season, each is a small one. */
const MANY_SOWINGS = 4;

/** How much of a bed an amount is. Crops that are sown little and often need half as much. */
export function shareOfBed({ succession }: Crop, amount: GrowItem['amount'] = 'some'): number {
  const share = { little: 0.25, some: 0.5, lots: 1 }[amount];
  return succession && succession.maxSowings >= MANY_SOWINGS ? share / 2 : share;
}

/** 'about half a bed' */
export function shareWords(crop: Crop, amount?: GrowItem['amount']): string {
  const share = shareOfBed(crop, amount);
  if (share >= 1) return 'about a whole bed';
  if (share >= 0.5) return 'about half a bed';
  return share >= 0.25 ? 'about a quarter of a bed' : 'about an eighth of a bed';
}

// ── On the list or planted ───────────────────────────────────────────────────

type Planted = Pick<Planting, 'growItemId'>;

/**
 * The crops on the list that have become a planting. One that has lost its bed still stands for its
 * crop, because it is the one to find a new bed for.
 */
export const plantedItems = (plantings: readonly Planted[]): ReadonlySet<string> =>
  new Set(plantings.flatMap(({ growItemId }) => growItemId ?? []));

/** A crop that is wanted at a time of its own can be planted this much sooner or later. */
const SAME_TIME_DAYS = 31;

/** How long there is between the two, or 0 when they share a day. */
const daysApart = (a: DateWindow, b: DateWindow) =>
  Math.max(0, daysBetween(a.to, b.from), daysBetween(b.to, a.from));

/**
 * The crop on the list that a new planting is for: the same one, for that season and about that
 * time, which has none yet. One of the same variety goes before one that names none, and then the
 * one that is wanted nearest to when it is started.
 */
export function itemFor(
  {
    cropId,
    varietyId,
    seasonYear,
    start,
  }: Pick<GrowItem, 'cropId' | 'varietyId' | 'seasonYear'> & { start: DateWindow },
  items: readonly GrowItem[],
  plantings: readonly Planted[],
): GrowItem | undefined {
  const planted = plantedItems(plantings);
  const distance = (item: GrowItem) =>
    item.start ? daysApart(item.start, start) : SAME_TIME_DAYS + 1;
  const isOther = (item: GrowItem) => Number(item.varietyId !== varietyId);
  return items
    .filter(
      (item) =>
        item.cropId === cropId &&
        item.seasonYear === seasonYear &&
        !planted.has(item.id) &&
        (!item.varietyId || !varietyId || item.varietyId === varietyId) &&
        (!item.start || distance(item) <= SAME_TIME_DAYS),
    )
    .sort((a, b) => isOther(a) - isOther(b) || distance(a) - distance(b))[0];
}

/**
 * The time that was asked for when these days were planned, as far as they show it: all of a month,
 * or a single day, which opens a week. Any others were chosen by the app, and so were those that it
 * would choose itself.
 */
function askedIn(
  { from, to }: DateWindow,
  choice: CropChoice,
  frost: FrostDates,
): DateWindow | undefined {
  const usual = nextPlan(choice, frost, from)[firstStage(choice.method)];
  if (usual?.from === from && usual.to === to) return undefined;
  if (isWholeMonth({ from, to })) return { from, to };
  return daysFor({ from, to: from }, from).to === to ? { from, to: from } : undefined;
}

/** Whether these days were planned for that month, which may have begun by then, or that day. */
const isFor = (asked: DateWindow, planned: DateWindow) =>
  asked.from === asked.to
    ? planned.from === asked.from
    : planned.from >= asked.from && planned.to === asked.to;

/**
 * What the list says about a crop that is taken out of its bed again. It says what it said before,
 * however long ago that was, unless the owner has asked for another month or day since. Its variety
 * is the one that was planted.
 */
export function backOnList(
  planting: Pick<Planting, 'plan' | 'methodId' | 'seasonYear'> &
    Pick<GrowItem, 'varietyId' | 'varietyName' | 'seedPacketId'>,
  growing: Growing,
  before: Pick<GrowItem, 'seasonYear' | 'start' | 'methodId'> | undefined,
  frost: FrostDates,
  today: ISODate,
): Pick<
  GrowItem,
  'seasonYear' | 'start' | 'methodId' | 'varietyId' | 'varietyName' | 'seedPacketId'
> {
  const { plan, methodId, varietyId, varietyName, seedPacketId } = planting;
  const named = { varietyId, varietyName, seedPacketId };
  const method = methodOf(growing.crop, methodId);
  const planned = plan[firstStage(method)];
  const isAsBefore = planned && before?.start && isFor(before.start, planned);
  const start =
    planned && !isAsBefore ? askedIn(planned, { ...growing, method }, frost) : undefined;
  if (before && !start) {
    const { seasonYear, start, methodId } = before;
    return { ...named, seasonYear, start, methodId };
  }
  const seasonYear = seasonFor(growing.crop, planting);
  const inWay = (way: Planting['methodId'] | undefined) =>
    outlookFor(growing, { start, methodId: way, seasonYear }, frost, today);
  // The way of growing was a choice when another one suits the time and this one is still possible.
  const isChosen =
    inWay(undefined).method.id !== methodId && inWay(methodId).seasonYear === seasonYear;
  return { ...named, seasonYear, start, methodId: isChosen ? methodId : undefined };
}
