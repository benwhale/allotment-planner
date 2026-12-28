/** Crops on the grow list: when each is started before it has a bed, and which plantings are its. */
import { daysBetween, yearOf } from '../dates';
import { groundSpan, growingSeason, seasonAfter } from '../rotation';
import {
  type CropChoice,
  daysFor,
  expectationOf,
  firstStage,
  isPerennial,
  methodFor,
  methodOf,
  nextPlan,
  nextStart,
  otherWays,
  type Plan,
  planFrom,
  seasonYearOf,
  stageWords,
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
  Pin,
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

/** The dates of a planting that has not been started. */
export interface Dates {
  plan: Plan;
  pinned: Pin[];
}

/**
 * Whether it is too late for the dates of a plan, so that it needs new ones. In another bed that can
 * be sooner or later, because a cover moves the last day for most crops.
 */
export const isTooLate = (
  { crop, variety, method }: CropChoice,
  { plan, pinned }: Dates,
  frost: FrostDates,
  today: ISODate,
): boolean => {
  const stored = { plan, pinned, actual: {}, methodId: method.id };
  return expectationOf(stored, { crop, variety, frost, today }).lapsed;
};

/** When a crop is wanted, as the grow list says it or a plan has it. */
export type Asked = Pick<GrowItem, 'start' | 'methodId' | 'seasonYear'> & {
  /** The dates that a plan has, for each of its sowings. It keeps them until it is too late. */
  kept?: readonly Dates[] | undefined;
};

/** How and when a crop on the list would be started, and what follows from that. */
export function outlookFor(
  { crop, variety }: Growing,
  { start: asked, methodId, seasonYear, kept }: Asked,
  frost: FrostDates,
  today: ISODate,
): Outlook {
  if (kept?.[0] && methodId) {
    const choice = { crop, variety, method: methodOf(crop, methodId) };
    if (!isTooLate(choice, kept[0], frost, today)) {
      return outlookOf(choice, kept[0], seasonYear, frost, today);
    }
  }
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
  const nextIn = (ways: CropMethod[]) => {
    const chances = [today, `${seasonYear - 1}-09-01`, `${seasonYear}-01-01`]
      .filter((day) => day >= today)
      .map((day) => {
        const method = usualMethod({ crop: { ...crop, methods: ways }, variety }, frost, day);
        const plan = nextPlan({ crop, variety, method }, frost, day);
        return { day, method, plan, seasonYear: seasonOfPlan(plan) };
      });
    type Chance = (typeof chances)[number];
    return (chances.find((c) => c.seasonYear >= seasonYear) ?? chances[0]) as Chance;
  };
  let best = nextIn(methodId ? [methodOf(crop, methodId)] : crop.methods);
  if (!methodId && best.seasonYear > seasonYear) {
    // Beans that are meant for autumn can still go in in spring, when it is wanted for that year.
    const others = otherWays({ crop, variety });
    const inTime = others.length > 0 ? nextIn(others) : best;
    if (inTime.seasonYear === seasonYear) best = inTime;
  }
  const { day, method, plan } = best;
  const next = nextStart({ crop, variety, method }, frost, day);
  const start = plan[firstStage(method)] ?? next.window;
  // What is only wanted for a later season does not start now, even if it could.
  const inTime = day === today ? next : { ...next, isOpen: false, window: start };
  const words = startWords(crop, inTime, today);
  return { method, plan, start, words, seasonYear: best.seasonYear, isPast };
}

/** The same for a plan. When its time has gone by, it is still to be done, as soon as can be. */
function outlookOf(
  { crop, variety, method }: CropChoice,
  { plan, pinned }: Dates,
  seasonYear: number,
  frost: FrostDates,
  today: ISODate,
): Outlook {
  const stored = { plan, pinned, actual: {}, methodId: method.id };
  const { stages } = expectationOf(stored, { crop, variety, frost, today });
  const stage = firstStage(method);
  const due = plan[stage] ?? { from: today, to: today };
  const isLate = due.to < today;
  return {
    method,
    plan: Object.fromEntries(stages.map(({ stage, expected }) => [stage, expected])),
    start: isLate ? { from: today, to: today } : due,
    words: isLate
      ? `${stageWords(stage, crop, method).todo} soon`
      : wantedWords(crop, method, due, today),
    seasonYear: seasonFor(crop, { plan, seasonYear }),
    isPast: false,
  };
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

/**
 * How much of a bed is 'some' of a crop, where that is not half of it. These are our own judgements:
 * what is quick to grow gets a row in ground that is to spare. The grow list goes by numbers of
 * plants for most crops (`numbers.ts`), and by this for those that nobody counts.
 */
export const USUAL_SHARES: Readonly<Record<string, number>> = {
  pea: 0.5,
  mangetout: 0.5,
  'dwarf-french-bean': 0.5,
  radish: 1 / 12,
  rocket: 1 / 12,
  mizuna: 1 / 12,
  'spring-onion': 1 / 12,
};

function usualShare({ id, succession, category }: Sized): number {
  const known = USUAL_SHARES[id];
  if (known !== undefined) return known;
  const share = category === 'herb' ? 0.125 : 0.5;
  return succession && succession.maxSowings >= MANY_SOWINGS ? share / 2 : share;
}

type Sized = Pick<Crop, 'id' | 'succession' | 'category'>;

/**
 * How much of a bed is asked for, for each sowing, and never more than all of it. Crops that are sown little and often need half as
 * much, and so does each sowing of one that is sown again. A few plants of a herb go a long way.
 */
export function shareOfBed(
  crop: Sized,
  {
    amount = 'some',
    succession: isSownAgain = false,
  }: Pick<GrowItem, 'amount' | 'succession'> = {},
): number {
  const share = Math.min(1, usualShare(crop) * { little: 0.5, some: 1, lots: 2 }[amount]);
  return isSownAgain ? share / 2 : share;
}

/** 'about half a bed' */
export function shareWords(crop: Crop, asked?: Pick<GrowItem, 'amount' | 'succession'>): string {
  const share = shareOfBed(crop, asked);
  if (share >= 1) return 'about a whole bed';
  if (share >= 0.75) return 'about three quarters of a bed';
  if (share >= 0.5) return 'about half a bed';
  if (share >= 0.25) return 'about a quarter of a bed';
  return share >= 0.125 ? 'about an eighth of a bed' : 'a corner of a bed';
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

type Named = Pick<GrowItem, 'varietyId' | 'varietyName'>;

/** One that the library does not know only has a name. Undefined when nobody has said which. */
const nameOf = ({ varietyId, varietyName }: Named) => varietyName ?? varietyId;

export const isSameVariety = (a: Named, b: Named): boolean =>
  a.varietyId && b.varietyId ? a.varietyId === b.varietyId : nameOf(a) === nameOf(b);

/** How long there is between the two, or 0 when they share a day. */
const daysApart = (a: DateWindow, b: DateWindow) =>
  Math.max(0, daysBetween(a.to, b.from), daysBetween(b.to, a.from));

/**
 * The crop on the list that a new planting is for: the same one, for that season and about that
 * time, which has none yet. One of the same variety goes before one that names none, and then the
 * one that is wanted nearest to when it is started. One without a time of its own is wanted at the
 * best one, but does for any other as well. One whose time has gone by does for any, after the others.
 */
export function itemFor(
  wanted: Pick<GrowItem, 'cropId' | 'varietyId' | 'varietyName' | 'seasonYear'> & {
    start: DateWindow;
  },
  items: readonly GrowItem[],
  plantings: readonly Planted[],
  { crop, frost, today }: { crop: Crop; frost: FrostDates; today: ISODate },
): GrowItem | undefined {
  const { cropId, seasonYear, start } = wanted;
  const planted = plantedItems(plantings);
  const hasTime = (item: GrowItem) => item.start !== undefined && item.start.to >= today;
  const distance = (item: GrowItem) => {
    if (item.start) return hasTime(item) ? daysApart(item.start, start) : SAME_TIME_DAYS + 1;
    const variety = crop.varieties.find(({ id }) => id === item.varietyId);
    const best = outlookFor({ crop, variety }, item, frost, today).start;
    // On the same day, the one that was asked for that day comes first.
    return Math.min(daysApart(best, start) + 0.5, SAME_TIME_DAYS + 1);
  };
  const isOther = (item: GrowItem) => Number(!isSameVariety(item, wanted));
  return items
    .filter(
      (item) =>
        item.cropId === cropId &&
        item.seasonYear === seasonYear &&
        !planted.has(item.id) &&
        (!nameOf(item) || !nameOf(wanted) || isSameVariety(item, wanted)) &&
        (!hasTime(item) || distance(item) <= SAME_TIME_DAYS),
    )
    .sort((a, b) => isOther(a) - isOther(b) || distance(a) - distance(b))[0];
}
