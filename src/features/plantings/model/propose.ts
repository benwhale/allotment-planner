/**
 * Works out a whole new planting from a crop and a bed: how it is started, when, where in the bed
 * and how many. The user changes what they like, and the rest follows.
 */
import { addDays, daysBetween, yearOf } from '@/domain/dates';
import { area, largestFreeRect, localBedShape } from '@/domain/geometry';
import {
  type CropChoice,
  firstStage,
  groundPeriod,
  isTransplanted,
  mostSowings,
  nextPlan,
  type Plan,
  planForGap,
  planFrom,
  plantingAgeDays,
  seasonYearOf,
  successionPlan,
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
  | { region: Shape };

/** Something that has already been done. */
export interface Started {
  stage: 'sowIndoors' | 'sowDirect' | 'plantOut';
  date: ISODate;
}

/** What the user can change about a proposal. */
export interface Wish {
  method: CropMethod;
  layout: Layout;
  amount: Amount;
  /** Rows run the other way from what suits the ground best. */
  isTurned?: boolean;
  /** The first day for sowing or planting. Absent = at the next chance. */
  from?: ISODate | undefined;
  /** It is growing already. */
  started?: Started | undefined;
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
  /** The season ends before all the repeat sowings could be made. */
  stoppedBySeason: boolean;
}

type Growing = Pick<CropChoice, 'crop' | 'variety'>;

// ── What to start from ───────────────────────────────────────────────────────

/** A way of growing that can begin this soon is taken over a better one that cannot. */
const SOON_DAYS = 14;
/** Ways of growing that crop within about this long of each other are for the same season. */
const SAME_SEASON_DAYS = 120;

/**
 * How the crop is best started from now on: in the way that the library puts first, unless that has
 * to wait for another season, or another way can begin now.
 */
export function usualMethod(
  { crop, variety }: Growing,
  { frost, today }: Pick<Place, 'frost' | 'today'>,
): CropMethod {
  const ways = crop.methods.map((method) => {
    const plan = nextPlan({ crop, variety, method }, frost, today);
    const start = plan[firstStage(method)]?.from ?? today;
    const ready = (plan.firstHarvest ?? plan.clear)?.from ?? start;
    return { method, ready, isOpen: daysBetween(today, start) <= SOON_DAYS };
  });
  const soonest = ways.map((w) => w.ready).sort()[0] ?? today;
  const inSeason = ways.filter((w) => daysBetween(soonest, w.ready) <= SAME_SEASON_DAYS);
  const best = inSeason.find((w) => w.isOpen) ?? inSeason[0];
  return (best?.method ?? crop.methods[0]) as CropMethod;
}

/** Sweetcorn is pollinated by the wind, so it goes in a block. Green manures are scattered. */
export function usualLayout(crop: Crop): Layout {
  if (crop.category === 'green-manure') return 'broadcast';
  return crop.glyph === 'sweetcorn' ? 'block' : 'rows';
}

/** Crops that are sown little and often get part of the free ground, and the rest all of it. */
export const usualAmount = ({ succession }: Crop): Amount => ({
  share: succession && succession.maxSowings >= 4 ? 0.25 : 1,
});

export const usualWish = (growing: Growing, place: Pick<Place, 'frost' | 'today'>): Wish => ({
  method: usualMethod(growing, place),
  layout: usualLayout(growing.crop),
  amount: usualAmount(growing.crop),
});

/** How often to sow a crop again and how many times, as a first suggestion. */
export function usualRepeat({ succession }: Crop): NonNullable<Wish['repeat']> {
  const { intervalDays = 21, maxSowings = 4 } = succession ?? {};
  return { everyDays: intervalDays, times: Math.min(4, maxSowings) };
}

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
  const { dated, stoppedBySeason } = repeated(slot.dated, brief);
  const periods = dated.map((d) => ({ dated: d, ...periodOf(d, brief) }));
  const free = periods.length > 1 ? freeThroughout(periods, slot.neighbours, place) : slot.free;
  const plots = allot(free, periods.length, brief);
  const sowings = periods.map(({ dated: d, from, until }, i): Sowing => {
    const { region, fit } = plots[i] as Plot;
    const seasonYear = seasonYearOf(d.plan) ?? yearOf(from);
    return { ...d, region, fit, from, until, seasonYear };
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
    stoppedBySeason,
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

/** Nobody sows to the day, so a chosen day opens a week. */
const SOWING_DAYS = 6;

const oneDay = (date: ISODate) => ({ from: date, to: date });
const planned = (plan: Plan): Dated => ({ plan, pinned: [], actual: {} });

/** The dates to go by, for the first sowing or the only one. */
function chooseSlot(brief: Brief): Slot {
  const { choice, wish, place } = brief;
  const { frost, today, neighbours } = place;
  if (wish.started) return slotFor(alreadyStarted(choice, wish.started, frost), brief);
  if (wish.from) {
    const start = { from: wish.from, to: addDays(wish.from, SOWING_DAYS) };
    return slotFor(planned(planFrom(choice, start, frost)), brief);
  }

  const next = slotFor(planned(nextPlan(choice, frost, today)), brief);
  if (isRoomy(next, brief)) return next;
  // Otherwise the first time that enough ground comes free.
  let best = next;
  const comesFree = new Set(neighbours.flatMap(({ until }) => until ?? []));
  for (const day of [...comesFree].filter((date) => date > today).sort()) {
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

function periodOf(dated: Dated, { choice, place }: Brief): Period {
  const { crop, variety, method } = choice;
  const { frost, today } = place;
  const ground = groundPeriod({ ...dated, methodId: method.id }, { crop, variety, frost, today });
  return { from: ground?.from ?? today, until: ground?.until ?? null };
}

/** What has been done so far, with the dates that follow from it. */
function alreadyStarted(choice: CropChoice, { stage, date }: Started, frost: FrostDates): Dated {
  const actual = { [stage]: date };
  if (stage !== 'plantOut' || !isTransplanted(choice.method)) {
    return { plan: planFrom(choice, oneDay(date), frost), pinned: [], actual };
  }
  // Nobody knows when bought or forgotten plants were sown, so they were of the usual age.
  const sown = addDays(date, -plantingAgeDays(choice.method));
  return { plan: planFrom(choice, oneDay(sown), frost, oneDay(date)), pinned: [], actual };
}

function repeated(
  first: Dated,
  { choice, wish, place }: Brief,
): { dated: Dated[]; stoppedBySeason: boolean } {
  const start = first.plan[firstStage(choice.method)]?.from;
  if (!wish.repeat || !start) return { dated: [first], stoppedBySeason: false };
  const { everyDays, times } = wish.repeat;
  const options = { firstSow: start, intervalDays: everyDays, count: times };
  const { sowings, stoppedBySeason } = successionPlan(choice, place.frost, options);
  // The first may have been done already, or be tied to the day that the ground comes free.
  const isFixed = first.pinned.length > 0 || Object.keys(first.actual).length > 0;
  const dated = sowings.map(({ plan }, i) => (i === 0 && isFixed ? first : planned(plan)));
  return { dated, stoppedBySeason };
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
  if ('region' in amount) {
    return sharing({ ...slot, region: amount.region }, slot.neighbours, place).length === 0;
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

/** The ground for each sowing. A bed that is full is used whole, and the caller says so. */
function allot(free: FreeSpace, times: number, { wish, spacing, place }: Brief): Plot[] {
  const { amount, layout, isTurned = false } = wish;
  const whole = localBedShape(place.bed.shape);
  const fill = (region: Shape | undefined): Plot => {
    const usual = fitPlants(region ?? whole, spacing, layout);
    const rowDirectionDeg = acrossIf(isTurned, usual.rowDirectionDeg);
    const fit = isTurned ? fitPlants(region ?? whole, spacing, layout, { rowDirectionDeg }) : usual;
    return { region, fit };
  };

  const isDrawn = 'region' in amount;
  if (isDrawn && times === 1) return [fill(amount.region)];
  const isAll = !isDrawn && 'share' in amount && amount.share >= 1;
  if (isAll && times === 1 && (!free.largest || free.freeFraction >= WHOLE)) {
    return [fill(undefined)];
  }
  const ground = isDrawn ? largestFreeRect(amount.region, []) : free.largest;
  if (!ground) return Array.from({ length: times }, () => fill(undefined));
  if (isAll && times === 1) return [fill(ground)];

  // Strips side by side along the longer side, each with room for its share of the plants.
  const [strip] = strips(ground, times) as [Rect, ...Rect[]];
  const share = 'share' in amount ? Math.min(1, amount.share * times) : 1;
  const most = fitPlants(strip, spacing, layout).capacity;
  const wanted = 'plants' in amount ? amount.plants : Math.max(1, Math.ceil(most * share));
  const picked = regionForCount(strip, spacing, layout, wanted);
  const rowDirectionDeg = acrossIf(isTurned, picked?.rowDirectionDeg ?? 0);
  const turned =
    picked && isTurned
      ? regionForCount(strip, spacing, layout, wanted, { rowDirectionDeg })
      : picked;
  if (!turned) return strips(ground, times).map((part) => fill(part));
  const plantCount = 'plants' in amount ? { plantCount: wanted } : {};
  return Array.from({ length: times }, (_, i) => {
    const region = shifted(turned.region, ground, i);
    const options = { rowDirectionDeg: turned.rowDirectionDeg, ...plantCount };
    return { region, fit: fitPlants(region, spacing, layout, options) };
  });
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
