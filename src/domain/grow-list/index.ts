/** Crops on the grow list: when each is started before it has a bed, and which plantings are its. */
import { groundSpan, growingSeason, seasonAfter } from '../rotation';
import {
  type CropChoice,
  daysFor,
  firstStage,
  isPerennial,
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
 * is for the year after, and broccoli that is picked in spring for the year before. What comes back
 * every year is for the first season that it stands.
 */
export function seasonFor(
  crop: Crop,
  { plan, actual = {} }: Partial<Pick<Planting, 'actual'>> & { plan: Plan },
): number {
  const { from, to } = groundSpan({ plan, actual }, crop);
  const year = seasonYearOf(plan);
  if (isPerennial(crop) || year === null) return from ? seasonAfter(from) : (year ?? 0);
  return growingSeason({ from, to }, year);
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
  if (asked && !isPast) {
    const method = methodId ? methodOf(crop, methodId) : methodFor({ crop, variety }, asked, frost);
    const start = daysFor(asked, today);
    const plan = planFrom({ crop, variety, method }, start, frost);
    const words = wantedWords(crop, method, asked, today);
    return { method, plan, start, words, seasonYear: seasonFor(crop, { plan }), isPast };
  }
  // The next chance, unless that is for an earlier season than the one it is wanted for.
  const chances = [today, `${seasonYear - 1}-09-01`, `${seasonYear}-01-01`]
    .filter((day) => day >= today)
    .map((day) => {
      const method = methodId
        ? methodOf(crop, methodId)
        : usualMethod({ crop, variety }, frost, day);
      const plan = nextPlan({ crop, variety, method }, frost, day);
      return { day, method, plan, seasonYear: seasonFor(crop, { plan }) };
    });
  type Chance = (typeof chances)[number];
  const best = (chances.find((c) => c.seasonYear >= seasonYear) ?? chances[0]) as Chance;
  const { day, method, plan } = best;
  const next = nextStart({ crop, variety, method }, frost, day);
  return {
    method,
    plan,
    start: plan[firstStage(method)] ?? next.window,
    words: startWords(crop, { ...next, isOpen: next.window.from <= today }, today),
    seasonYear: best.seasonYear,
    isPast,
  };
}

/** The season for a crop that goes on the list without a date: that of its next chance. */
export function nextSeason(growing: Growing, frost: FrostDates, today: ISODate): number {
  const method = usualMethod(growing, frost, today);
  return seasonFor(growing.crop, { plan: nextPlan({ ...growing, method }, frost, today) });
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

/**
 * The crop on the list that a new planting is for: the same one, for that season, which has none
 * yet. One of the same variety goes before one that names none.
 */
export function itemFor(
  { cropId, varietyId, seasonYear }: Pick<GrowItem, 'cropId' | 'varietyId' | 'seasonYear'>,
  items: readonly GrowItem[],
  plantings: readonly Planted[],
): GrowItem | undefined {
  const planted = plantedItems(plantings);
  const open = items.filter(
    (item) =>
      item.cropId === cropId &&
      item.seasonYear === seasonYear &&
      !planted.has(item.id) &&
      (!item.varietyId || !varietyId || item.varietyId === varietyId),
  );
  return open.find((item) => item.varietyId === varietyId) ?? open[0];
}

/** Both on the same days, at least in part. */
const overlap = (a: DateWindow, b: DateWindow) => a.from <= b.to && b.from <= a.to;

/** A single day is stored for what was planned from a single day: see `daysFor`. */
const asAsked = ({ from, to }: DateWindow): DateWindow =>
  daysFor({ from, to: from }, from).to === to ? { from, to: from } : { from, to };

/**
 * What the list says about a crop that is taken out of its bed again: what it said before, unless
 * the crop has been given other dates since.
 */
export function backOnList(
  planting: Pick<Planting, 'plan' | 'methodId' | 'varietyId' | 'varietyName' | 'seedPacketId'>,
  growing: Growing,
  before: Pick<GrowItem, 'start' | 'methodId'> | undefined,
  frost: FrostDates,
  today: ISODate,
): Pick<
  GrowItem,
  'seasonYear' | 'start' | 'methodId' | 'varietyId' | 'varietyName' | 'seedPacketId'
> {
  const { plan, methodId, varietyId, varietyName, seedPacketId } = planting;
  const seasonYear = seasonFor(growing.crop, { plan });
  const planned = plan[firstStage(methodOf(growing.crop, methodId))];
  const outlook = outlookFor(growing, { ...before, seasonYear }, frost, today);
  const isAsBefore =
    !planned || (outlook.method.id === methodId && overlap(outlook.start, planned));
  return {
    seasonYear,
    varietyId,
    varietyName,
    seedPacketId,
    start: isAsBefore ? before?.start : asAsked(planned),
    methodId: isAsBefore ? before?.methodId : methodId,
  };
}
