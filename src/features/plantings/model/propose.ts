/**
 * Works out a whole new planting from a crop and a bed: how it is started, when, where in the bed
 * and how many. The user changes what they like, and the rest follows.
 */
import { addDays, daysBetween, yearOf } from '@/domain/dates';
import { area, largestFreeRect, localBedShape } from '@/domain/geometry';
import { outlookFor } from '@/domain/grow-list';
import {
  asPlanned,
  type CropChoice,
  daysFor,
  expectationOf,
  firstStage,
  groundPeriod,
  isPerennial,
  isTransplanted,
  methodFor,
  mostSowings,
  nextPlan,
  type Plan,
  planForGap,
  planFrom,
  plantingAgeDays,
  resolveMethod,
  seasonAhead,
  seasonYearOf,
  successionPlan,
  suitedWays,
  suitOf,
  usualMethod,
  withVariety,
} from '@/domain/schedule';
import {
  clashes,
  type Fit,
  type FreeSpace,
  fitPlants,
  freeDuring,
  type Layout,
  type Occupant,
  regionForCount,
  type Spacing,
} from '@/domain/spacing';
import type {
  Bed,
  Crop,
  CropMethod,
  DateWindow,
  FrostDates,
  ISODate,
  Pin,
  Planting,
  Rect,
  Shape,
  Variety,
} from '@/domain/types';

/** Another planting in the bed, for as long as it is there. */
export interface Neighbour extends Occupant {
  /** As it reads in a sentence: 'first early potatoes'. */
  noun: string;
  /** The day it could be out if the ground were wanted. */
  soonest: ISODate | null;
}

/** The bed to plant in, as far as a new crop is concerned. */
export interface Place {
  bed: Pick<Bed, 'shape'>;
  neighbours: readonly Neighbour[];
  /** Already moved for what covers the bed. */
  frost: FrostDates;
  today: ISODate;
}

export type Amount =
  /** Part of the ground that is free, for each sowing. */
  | { share: number }
  /** Plants in each sowing. */
  | { plants: number }
  /** Drawn in the bed, for all sowings together. */
  | { region: Shape }
  /** Where each of the sowings is in this bed already. */
  | { spots: readonly Spot[] };

/** The ground of a planting. */
export type Spot = Pick<Planting, 'region' | 'plantCount'>;

/** The dates of a planting that has not been started. */
export type Dates = Pick<Sowing, 'plan' | 'pinned'>;

/** Something that has already been done. */
export interface Started {
  /** Only sown so far, or planted where it is to grow. */
  as: 'sown' | 'planted';
  date: ISODate;
}

/** What the user can change about a proposal. */
export interface Wish {
  method: CropMethod;
  /** The user asked for this way of growing. Otherwise it goes by the time. */
  isMethodChosen?: boolean;
  layout: Layout;
  amount: Amount;
  /** Rows run the other way from what suits the ground best. */
  isTurned?: boolean;
  /** When to sow or plant it: a day, or all of a month. Absent = at the next chance. */
  start?: DateWindow | undefined;
  /** The growing season that it is wanted for. Absent = the first that there is a chance for. */
  season?: number | undefined;
  /** The next chance is one after this day, which follows from the season. */
  notBefore?: ISODate | undefined;
  /** It is growing already. */
  started?: Started | undefined;
  /** The dates that its sowings have, to stay as they are. */
  kept?: readonly Dates[] | undefined;
  /** Sow the same again later. Absent = once. */
  repeat?: { everyDays: number; times: number } | undefined;
}

/** One planting of the proposal, ready to be stored. */
export interface Sowing {
  plan: Plan;
  pinned: Pin[];
  actual: Planting['actual'];
  /** Bed-local. Absent = the whole bed. */
  region?: Shape | undefined;
  fit: Fit;
  /** Its time in the bed. */
  from: ISODate;
  until: ISODate | null;
  /** From the first picking to the last, or the next season of what is picked every year. */
  harvest: DateWindow | null;
  seasonYear: number;
}

/** Crops that a new one waits for, and the day by which they have to be out. */
export interface Follows {
  neighbours: Neighbour[];
  by: ISODate;
  /** That is sooner than they would have been. */
  isHurried: boolean;
}

export interface Proposal {
  crop: Crop;
  variety: Variety | undefined;
  wish: Wish;
  sowings: Sowing[];
  follows: Follows | null;
  /** Days that young plants wait in their pots for the ground. */
  holdDays: number;
  /** Crops that would still be on the same ground. */
  shares: Neighbour[];
  /** The largest piece of free ground, bed-local. Null when the bed is full all that time. */
  room: Rect | null;
  /** The most plants that there is room for in each sowing. */
  mostPlants: number;
}

type Growing = Pick<CropChoice, 'crop' | 'variety'>;

// ── What to start from ───────────────────────────────────────────────────────

/** Sweetcorn is pollinated by the wind, so it goes in a block. Green manures are scattered. */
export function usualLayout(crop: Crop): Layout {
  if (crop.category === 'green-manure') return 'broadcast';
  return crop.glyph === 'sweetcorn' ? 'block' : 'rows';
}

/** Crops that are sown little and often get part of the free ground, and the rest all of it. */
export const usualAmount = ({ succession }: Crop): Amount => ({
  share: succession && succession.maxSowings >= 4 ? 0.25 : 1,
});

/** The day from which the next chance counts. */
const soonestDay = (
  { notBefore }: Pick<Wish, 'notBefore'>,
  { today }: Pick<Place, 'today'>,
): ISODate => (notBefore && notBefore > today ? notBefore : today);

/** Everything filled in, for the time that the user gave: how it is started goes by that. */
export function usualWish(
  growing: Growing,
  { frost, today }: Pick<Place, 'frost' | 'today'>,
  {
    start,
    started,
    season,
    method,
  }: Partial<Pick<Wish, 'start' | 'started' | 'season' | 'method'>> = {},
): Wish {
  const layout = usualLayout(growing.crop);
  const amount = usualAmount(growing.crop);
  if (started) return { method: startedMethod(growing, started, frost), layout, amount };
  if (start) return { method: methodFor(growing, daysFor(start, today), frost), layout, amount };
  if (season === undefined) return { method: usualMethod(growing, frost, today), layout, amount };
  // As the grow list has it. Beans that are meant for autumn can be sown in spring to be in time.
  const next = outlookFor(growing, { methodId: method?.id, seasonYear: season }, frost, today);
  return { method: next.method, notBefore: next.start.from, layout, amount };
}

/**
 * The same amount in other ground, or in another bed. One that has all of its bed gets all there is,
 * and one without a bed only has its number.
 */
export function asMuchAs(
  { region, plantCount }: Spot,
  bed: Pick<Bed, 'shape'> | undefined,
): Amount {
  if (plantCount && (region || !bed)) return { plants: plantCount };
  if (!region || !bed) return { share: 1 };
  return { share: Math.min(1, area(region) / area(localBedShape(bed.shape))) };
}

/** How often to sow a crop again and how many times, as a first suggestion. */
export function usualRepeat({ succession }: Crop): NonNullable<Wish['repeat']> {
  const { intervalDays = 21, maxSowings = 4 } = succession ?? {};
  return { everyDays: intervalDays, times: Math.min(4, maxSowings) };
}

// ── What is growing already ──────────────────────────────────────────────────

const isPlantable = (method: CropMethod): boolean =>
  isTransplanted(method) || firstStage(method) === 'plantOut';

/** How far a crop can have got when it is grown in this way: some are never moved. */
export const startsAs = (method: CropMethod): Started['as'][] => [
  ...(firstStage(method) === 'plantOut' ? [] : (['sown'] as const)),
  ...(isPlantable(method) ? (['planted'] as const) : []),
];

/** The stage that was the last to be done. */
export const startedStage = (method: CropMethod, as: Started['as']) =>
  as === 'planted' && isPlantable(method) ? 'plantOut' : firstStage(method);

/** A way of growing that is not for the variety has to fit the day this much better. */
const UNSUITED_DAYS = 30;

/**
 * The way of growing that fits what was done on a day: beans that were sown in November were not
 * sown in the way that is meant for spring. It is the one whose season that day was nearest to.
 */
export function startedMethod(
  { crop, variety }: Growing,
  { as, date }: Started,
  frost: FrostDates,
): CropMethod {
  const fitting = crop.methods.filter((method) => startsAs(method).includes(as));
  const ways = (fitting.length > 0 ? fitting : crop.methods).map((method) => {
    const windows = [-1, 0, 1].flatMap((n) => {
      const season = resolveMethod({ crop, variety, method }, frost, yearOf(date) + n);
      return season[startedStage(method, as)] ?? [];
    });
    const daysOff = Math.min(...windows.map((w) => daysOutside(w, date)));
    const isSuited = suitOf({ crop, variety }, method) !== 'unsuited';
    return { method, daysOff: isSuited ? daysOff : daysOff + UNSUITED_DAYS };
  });
  // Seed is more likely to be in this bed already than in pots that will go there.
  const isAway = (method: CropMethod) => as === 'sown' && isTransplanted(method);
  ways.sort((a, b) => a.daysOff - b.daysOff || Number(isAway(a.method)) - Number(isAway(b.method)));
  return (ways[0]?.method ?? crop.methods[0]) as CropMethod;
}

const daysOutside = ({ from, to }: DateWindow, date: ISODate): number =>
  Math.max(0, daysBetween(date, from), daysBetween(to, date));

/** Few plants that come back every year have to be older than this before they are picked. */
const YEARS_BACK = 6;

/**
 * When a crop that is growing now was probably planted, or else sown: in the middle of the last
 * season for that, if it would still be there. What comes back every year is old enough to pick.
 */
export function guessStarted(
  { crop, variety }: Growing,
  { frost, today }: Pick<Place, 'frost' | 'today'>,
  only?: Started['as'],
): Started {
  const isLikely = ({ plan: { plantOut, firstHarvest, clear }, actual }: Dated) => {
    if (isPerennial(crop)) return Boolean(firstHarvest && firstHarvest.from <= today);
    const leaves = plantOut && !actual.plantOut ? plantOut : clear;
    return !leaves || leaves.to >= today;
  };
  const guessesFor = (as: Started['as'], method: CropMethod) =>
    Array.from({ length: isPerennial(crop) ? YEARS_BACK : 2 }, (_, n) => {
      const choice: CropChoice = { crop, variety, method };
      const when = resolveMethod(choice, frost, yearOf(today) - n)[startedStage(method, as)];
      if (!when || when.from > today) return [];
      const started: Started = { as, date: earlier(midpoint(when), today) };
      return [{ started, fits: isLikely(alreadyStarted(choice, started, frost)) }];
    }).flat();
  // In its bed by now, and otherwise still in the pots that it was sown in. A way of growing that
  // suits the variety is likelier than one that does not.
  const methods = [...new Set([...suitedWays({ crop, variety }), ...crop.methods])];
  const ways = methods.flatMap((method) => startsAs(method).map((as) => ({ as, method })));
  const isThere = ({ as, method }: (typeof ways)[number]) => as === startsAs(method).at(-1);
  const guesses = [...ways.filter(isThere), ...ways.filter((way) => !isThere(way))]
    .filter(({ as }) => !only || as === only)
    .flatMap(({ as, method }) => guessesFor(as, method));
  const best = guesses.find((g) => g.fits) ?? guesses[0];
  return best?.started ?? { as: only ?? 'planted', date: today };
}

const earlier = (a: ISODate, b: ISODate): ISODate => (a < b ? a : b);

const midpoint = ({ from, to }: DateWindow): ISODate =>
  addDays(from, Math.floor(daysBetween(from, to) / 2));

// ── The proposal ─────────────────────────────────────────────────────────────

/** Everything there is to go on. */
interface Brief {
  choice: CropChoice;
  spacing: Spacing;
  wish: Wish;
  place: Place;
}

export function propose({ crop, variety }: Growing, wish: Wish, place: Place): Proposal {
  const choice: CropChoice = { crop, variety, method: wish.method };
  const { spacing } = withVariety(crop, variety);
  const brief: Brief = { choice, spacing, wish, place };
  const slot = chooseSlot(brief);
  const periods = repeated(slot.dated, brief).map((d) => ({ dated: d, ...periodOf(d, brief) }));
  const free = periods.length > 1 ? freeThroughout(periods, slot.neighbours, place) : slot.free;
  const { plots, mostPlants } = allot(free, periods.length, brief);
  const sowings = periods.map(({ dated: d, from, until }, i): Sowing => {
    const { region, fit } = plots[i] as Plot;
    const seasonYear = seasonYearOf(d.plan) ?? yearOf(from);
    return { ...d, region, fit, from, until, harvest: harvestOf(d, brief), seasonYear };
  });
  const others = sowings.flatMap((s) => sharing(s, slot.neighbours, place).map((n) => n.id));
  return {
    crop,
    variety,
    wish,
    sowings,
    follows: slot.follows,
    holdDays: slot.holdDays,
    shares: place.neighbours.filter((n) => others.includes(n.id)),
    room: free.largest,
    mostPlants,
  };
}

/** Plants in all. */
export const plantsIn = ({ sowings }: Pick<Proposal, 'sowings'>): number =>
  sowings.reduce((sum, { fit }) => sum + fit.count, 0);

/** The most sowings that the season has time for, the first included. */
export function mostTimes({ crop, variety, wish, sowings }: Proposal, frost: FrostDates): number {
  const first = sowings[0]?.plan[firstStage(wish.method)]?.from;
  const { everyDays } = wish.repeat ?? usualRepeat(crop);
  return first ? mostSowings({ crop, variety, method: wish.method }, frost, first, everyDays) : 1;
}

// ── When ─────────────────────────────────────────────────────────────────────

type Dated = Pick<Sowing, 'plan' | 'pinned' | 'actual'>;
type Period = Pick<Sowing, 'from' | 'until'>;

/** Dates for a crop, and the ground that is free for the whole of its time in the bed. */
interface Slot extends Period {
  dated: Dated;
  neighbours: readonly Neighbour[];
  free: FreeSpace;
  follows: Follows | null;
  holdDays: number;
}

const oneDay = (date: ISODate) => ({ from: date, to: date });
const planned = (plan: Plan): Dated => ({ plan, pinned: [], actual: {} });

/** The dates to go by, for the first sowing or the only one. */
function chooseSlot(brief: Brief): Slot {
  const { choice, wish, place } = brief;
  const { frost, today, neighbours } = place;
  if (wish.started) return slotFor(alreadyStarted(choice, wish.started, frost), brief);
  if (wish.start) {
    return slotFor(planned(planFrom(choice, daysFor(wish.start, today), frost)), brief);
  }
  const [kept] = datesOf(wish);
  if (kept) return slotFor(asBefore(kept, brief), brief);

  const soonestStart = soonestDay(wish, place);
  const next = slotFor(planned(nextPlan(choice, frost, soonestStart)), brief);
  if (isRoomy(next, brief)) return next;
  // Otherwise the first time that enough ground comes free.
  let best = next;
  const comesFree = new Set(neighbours.flatMap(({ until }) => until ?? []));
  for (const day of [...comesFree].filter((date) => date > soonestStart).sort()) {
    const leaving = neighbours.filter((n) => n.until === day);
    // They can only be hurried as far as the slowest of them.
    const soonest = leaving
      .map((n) => n.soonest ?? day)
      .sort()
      .at(-1);
    const gap = planForGap(choice, frost, { from: day, soonest, to: null }, today);
    if (!gap) continue;
    const by = gap.clearBy ?? day;
    const follows = { neighbours: leaving, by, isHurried: gap.clearBy !== null };
    // Planting out goes by the ground, unless the plants would not be ready until after it is free.
    const isTied = (gap.plan.plantOut?.from ?? day) <= (gap.clearBy ? (soonest ?? day) : day);
    const dated = { plan: gap.plan, pinned: isTied ? gap.pinned : [], actual: {} };
    const slot = slotFor(dated, brief, { follows, holdDays: gap.holdDays });
    if (isRoomy(slot, brief)) return slot;
    if (slot.free.largest && slot.free.freeCm2 > best.free.freeCm2) best = slot;
  }
  return best;
}

function slotFor(
  dated: Dated,
  brief: Brief,
  wait: Pick<Slot, 'follows' | 'holdDays'> = { follows: null, holdDays: 0 },
): Slot {
  const { place } = brief;
  const { follows } = wait;
  const neighbours = place.neighbours.map((n) =>
    follows?.isHurried && follows.neighbours.includes(n) ? { ...n, until: follows.by } : n,
  );
  const period = periodOf(dated, brief);
  const free = freeDuring(place.bed, neighbours, period.from, period.until);
  return { ...wait, ...period, dated, neighbours, free };
}

const asked = (dated: Dated, { choice, place }: Brief) => {
  const { crop, variety, method } = choice;
  const { frost, today } = place;
  return [
    { ...dated, methodId: method.id },
    { crop, variety, frost, today },
  ] as const;
};

function periodOf(dated: Dated, brief: Brief): Period {
  const ground = groundPeriod(...asked(dated, brief));
  return { from: ground?.from ?? brief.place.today, until: ground?.until ?? null };
}

function harvestOf(dated: Dated, brief: Brief): DateWindow | null {
  const { firstHarvest: first, lastHarvest: last = first } = dated.plan;
  if (!first || !last) return null;
  const [planting, ctx] = asked(dated, brief);
  return seasonAhead(expectationOf(planting, ctx), ctx) ?? { from: first.from, to: last.to };
}

/** What has been done so far, with the dates that follow from it. */
function alreadyStarted(choice: CropChoice, { as, date }: Started, frost: FrostDates): Dated {
  const stage = startedStage(choice.method, as);
  const actual = { [stage]: date };
  if (stage !== 'plantOut' || !isTransplanted(choice.method)) {
    return { plan: planFrom(choice, oneDay(date), frost), pinned: [], actual };
  }
  // Nobody knows when bought or forgotten plants were sown, so they were of the usual age.
  const sown = addDays(date, -plantingAgeDays(choice.method));
  return { plan: planFrom(choice, oneDay(sown), frost, oneDay(date)), pinned: [], actual };
}

/** The dates that its sowings keep, unless the user gives another time. */
const datesOf = ({ kept, start, started }: Wish): readonly Dates[] =>
  start || started ? [] : (kept ?? []);

/** Dates that stay, with those that follow from them as they are in this bed. */
function asBefore({ plan, pinned }: Dates, { choice, place }: Brief): Dated {
  const { crop, variety, method } = choice;
  const { frost, today } = place;
  const stored = { plan, pinned, actual: {}, methodId: method.id };
  const due = asPlanned(stored, { crop, variety, frost, today });
  // What the user set stays as it was set, also while something else is in its way.
  const own = pinned.flatMap(({ stage }) => (plan[stage] ? [[stage, plan[stage]]] : []));
  return { plan: { ...due, ...Object.fromEntries(own) }, pinned: [...pinned], actual: {} };
}

/** Closer together than this, sowings cannot be asked for. */
export const LEAST_DAYS = 3;

/** How many days there are between repeat sowings. Undefined when there are no two of them. */
export function daysApart(
  sowings: readonly Pick<Dates, 'plan'>[],
  method: CropMethod,
): number | undefined {
  const starts = sowings.flatMap(({ plan }) => plan[firstStage(method)]?.from ?? []);
  const [first = '', last = first] = [starts[0], starts.at(-1)];
  if (starts.length < 2) return undefined;
  return Math.max(LEAST_DAYS, Math.round(daysBetween(first, last) / (starts.length - 1)));
}

/** With the repeat sowings, as many as were asked for and the season has time for. */
function repeated(first: Dated, brief: Brief): Dated[] {
  const { choice, wish, place } = brief;
  const start = first.plan[firstStage(choice.method)]?.from;
  if (!wish.repeat || !start) return [first];
  const { everyDays, times } = wish.repeat;
  const options = { firstSow: start, intervalDays: everyDays, count: times };
  const { sowings } = successionPlan(choice, place.frost, options);
  // Some can have dates already. The first can also have been done, or be tied to the day that the
  // ground comes free.
  const isFixed = first.pinned.length > 0 || Object.keys(first.actual).length > 0;
  const before = datesOf(wish);
  // Once they are to be further apart than they were, or closer together, only the first stays.
  const apart = daysApart(before, choice.method) ?? everyDays;
  const kept = before.slice(0, apart === everyDays ? times : 1);
  const known = kept.length > 0 ? kept.map((d) => asBefore(d, brief)) : isFixed ? [first] : [];
  return [...known, ...sowings.slice(known.length).map(({ plan }) => planned(plan))];
}

// ── Where ────────────────────────────────────────────────────────────────────

/** With this much of the bed there is no need to look for more, unless the user asked for it. */
const ROOMY_SHARE = 0.25;
const ROOMY_CM2 = 10_000;
/** Areas are sampled, so an empty bed can seem to miss a sliver. */
const WHOLE = 0.995;

/** Whether there is ground for what the user wants, all the time that the crop is there. */
function isRoomy(slot: Slot, { wish, spacing, place }: Brief): boolean {
  const { amount, layout, repeat } = wish;
  const spots = 'region' in amount ? [amount] : 'spots' in amount ? amount.spots : undefined;
  if (spots) {
    const isTaken = ({ region }: Pick<Spot, 'region'>) =>
      sharing({ ...slot, region }, slot.neighbours, place).length > 0;
    return !spots.some(isTaken);
  }
  const { largest } = slot.free;
  if (!largest) return false;
  if ('plants' in amount) {
    const wanted = amount.plants * (repeat?.times ?? 1);
    return regionForCount(largest, spacing, layout, wanted) !== null;
  }
  const enough = Math.min(ROOMY_CM2, area(localBedShape(place.bed.shape)) * ROOMY_SHARE);
  return area(largest) >= enough && !fitPlants(largest, spacing, layout).tight;
}

/** Neighbours on the same ground at the same time. */
function sharing(
  { region, from, until }: Period & Pick<Sowing, 'region'>,
  neighbours: readonly Neighbour[],
  { bed }: Place,
): Neighbour[] {
  const found = clashes(bed, neighbours, { id: '', region, from, until });
  return neighbours.filter((n) => found.some(({ id }) => id === n.id));
}

function freeThroughout(
  periods: readonly Period[],
  neighbours: readonly Neighbour[],
  { bed }: Place,
): FreeSpace {
  const from = periods.map((p) => p.from).sort()[0] as ISODate;
  const ends = periods.map((p) => p.until);
  const until = ends.includes(null) ? null : (ends.sort().at(-1) as ISODate);
  return freeDuring(bed, neighbours, from, until);
}

type Plot = Pick<Sowing, 'region' | 'fit'>;

/**
 * The ground for each sowing, and the most plants that one of them has room for. A bed that is full
 * is shared, and the caller says so.
 */
function allot(
  free: FreeSpace,
  times: number,
  brief: Brief,
): { plots: Plot[]; mostPlants: number } {
  const { wish, spacing, place } = brief;
  const { amount, layout, isTurned = false } = wish;
  const whole = localBedShape(place.bed.shape);
  const fill = (region: Shape | undefined, count?: number): Plot => {
    const plantCount = count === undefined ? {} : { plantCount: count };
    const usual = fitPlants(region ?? whole, spacing, layout, plantCount);
    if (!isTurned) return { region, fit: usual };
    const rowDirectionDeg = acrossIf(isTurned, usual.rowDirectionDeg);
    const options = { ...plantCount, rowDirectionDeg };
    return { region, fit: fitPlants(region ?? whole, spacing, layout, options) };
  };
  const roomIn = (region: Shape | undefined) => fill(region).fit.capacity;

  if ('spots' in amount) {
    const { spots } = amount;
    const anew = asMuchAs(spots[0] ?? {}, place.bed);
    const elsewhere = allot(free, times, { ...brief, wish: { ...wish, amount: anew } });
    if (spots.length !== times) return elsewhere;
    const plots = spots.map(({ region, plantCount }) => fill(region, plantCount));
    const counts = plots.map(({ fit }) => fit.count);
    return { plots, mostPlants: Math.max(elsewhere.mostPlants, ...counts) };
  }
  const isDrawn = 'region' in amount;
  if (isDrawn && times === 1) {
    return { plots: [fill(amount.region)], mostPlants: roomIn(amount.region) };
  }
  const isWhole = !isDrawn && times === 1 && (!free.largest || free.freeFraction >= WHOLE);
  const isAll = 'share' in amount && amount.share >= 1;
  const ground = isDrawn
    ? largestFreeRect(amount.region, [])
    : (free.largest ?? largestFreeRect(whole, []));
  if (!ground || (isAll && isWhole)) {
    const plots = Array.from({ length: times }, () => fill(undefined));
    return { plots, mostPlants: roomIn(undefined) };
  }

  // Strips side by side along the longer side, each with room for its share of the plants.
  const parts = strips(ground, times);
  const [strip] = parts as [Rect, ...Rect[]];
  const most = roomIn(strip);
  const mostPlants = isWhole ? roomIn(undefined) : most;
  if (isAll && times === 1) return { plots: [fill(ground)], mostPlants };
  const share = 'share' in amount ? Math.min(1, amount.share * times) : 1;
  const wanted =
    'plants' in amount ? Math.min(amount.plants, mostPlants) : Math.max(1, Math.ceil(most * share));
  // Beds that are not rectangles have corners where a few more can go.
  if (isWhole && wanted > most) return { plots: [fill(undefined, wanted)], mostPlants };
  const picked = regionForCount(strip, spacing, layout, wanted);
  const rowDirectionDeg = acrossIf(isTurned, picked?.rowDirectionDeg ?? 0);
  const turned =
    picked && isTurned
      ? regionForCount(strip, spacing, layout, wanted, { rowDirectionDeg })
      : picked;
  if (!turned) return { plots: parts.map((part) => fill(part)), mostPlants };
  const plantCount = 'plants' in amount ? { plantCount: wanted } : {};
  const plots = parts.map((_, i) => {
    const region = shifted(turned.region, ground, i);
    const options = { rowDirectionDeg: turned.rowDirectionDeg, ...plantCount };
    return { region, fit: fitPlants(region, spacing, layout, options) };
  });
  return { plots, mostPlants };
}

const acrossIf = (isTurned: boolean, deg: number): number => (isTurned ? (deg + 90) % 180 : deg);

const isLong = ({ w, h }: Rect) => w >= h;

/** A rectangle cut into equal parts across its longer side. */
function strips(ground: Rect, parts: number): Rect[] {
  const length = Math.floor((isLong(ground) ? ground.w : ground.h) / parts);
  const part = isLong(ground) ? { ...ground, w: length } : { ...ground, h: length };
  return Array.from({ length: parts }, (_, i) => shifted(part, ground, i));
}

/** The nth of several equal strips that lie next to each other. */
function shifted(strip: Rect, ground: Rect, n: number): Rect {
  return isLong(ground)
    ? { ...strip, x: strip.x + strip.w * n }
    : { ...strip, y: strip.y + strip.h * n };
}
