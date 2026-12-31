/** When a crop can go into a bed that others are in, and how much ground it would have there. */
import { area, contains, localBedShape, type Vec } from '../geometry';
import {
  type CropChoice,
  groundPeriod,
  nextPlan,
  type Plan,
  planForGap,
  withVariety,
} from '../schedule';
import {
  type FreeSpace,
  fitPlants,
  freeDuring,
  type Layout,
  mostPlants,
  type Occupant,
  spacingOf,
  usualLayout,
} from '../spacing';
import type { Bed, FrostDates, ISODate, Pin, Planting, Rect, Support } from '../types';
import type { Warmth } from '../weather/warmth';
import { type Dates, seasonFor } from './index';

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
  /** What is usual there. Without it, or under glass, repeat sowings are spaced by days alone. */
  warmth?: Warmth | null | undefined;
}

/** The dates of a crop, and what has been done so far. */
export interface Dated extends Dates {
  actual: Planting['actual'];
}

/** Crops that a new one waits for, and the day by which they have to be out. */
export interface Follows {
  neighbours: Neighbour[];
  by: ISODate;
  /** That is sooner than they would have been. */
  isHurried: boolean;
}

/** When something is in the ground. What comes back every year stays. */
export interface Period {
  from: ISODate;
  until: ISODate | null;
}

/** Dates for a crop, and the ground that is free for the whole of its time in the bed. */
export interface Slot extends Period {
  dated: Dated;
  /** Those that make way for it are gone in time. */
  neighbours: readonly Neighbour[];
  free: FreeSpace;
  follows: Follows | null;
  /** Days that young plants wait in their pots for the ground. */
  holdDays: number;
}

/** What a crop has of a bed: nothing, hardly room for one plant, too little, or enough. */
const SPACES = ['none', 'tight', 'little', 'enough'] as const;
export type Space = (typeof SPACES)[number];

/** With this much of the bed there is no need to look for more. */
const ROOMY_SHARE = 0.25;
const ROOMY_CM2 = 10_000;
/** A piece that is smaller than this is what is left between the others, and not a place. */
const SLIVER_SHARE = 0.1;
const SLIVER_CM2 = 2500;

/** The space that stays free for the whole of a period. A bed with only slivers left is full. */
export function groundIn(
  { bed, neighbours }: Pick<Place, 'bed' | 'neighbours'>,
  from: ISODate,
  until: ISODate | null,
): FreeSpace {
  const free = freeDuring(bed, neighbours, from, until);
  const least = Math.min(SLIVER_CM2, area(localBedShape(bed.shape)) * SLIVER_SHARE);
  const isSliver = free.largest !== null && area(free.largest) < least;
  return isSliver ? { ...free, largest: null } : free;
}

/** A rectangle cut into equal parts across its longer side: one for each of several sowings. */
export function strips(ground: Rect, parts: number): Rect[] {
  const isLong = ground.w >= ground.h;
  const length = Math.floor((isLong ? ground.w : ground.h) / parts);
  return Array.from({ length: parts }, (_, i) =>
    isLong
      ? { ...ground, x: ground.x + length * i, w: length }
      : { ...ground, y: ground.y + length * i, h: length },
  );
}

/** How much of a crop is to go in, as far as anybody has said. */
export interface Quantity {
  /** In each sowing. */
  plants?: number | undefined;
  /** How many sowings there are to be, side by side. Absent = one. */
  times?: number | undefined;
  /** It takes all the ground that it can get, with its rows as they usually run. */
  fills?: boolean | undefined;
  /** Absent = as it is usually grown. */
  layout?: Layout | undefined;
  /** What holds it up. Absent = what usually does. */
  support?: Support | undefined;
}

type Growing = Pick<CropChoice, 'crop' | 'variety'>;

/** How many plants each sowing has room for on a piece of ground. */
export function roomForEach(
  ground: Rect,
  { crop, variety }: Growing,
  { times = 1, fills = false, layout = usualLayout(crop), support }: Quantity,
): number {
  const spacing = spacingOf(withVariety(crop, variety), { support });
  const [strip = ground] = strips(ground, times);
  return fills ? fitPlants(strip, spacing, layout).capacity : mostPlants(strip, spacing, layout);
}

/** Whether there is room for that. Without a number, a good part of the bed is enough. */
export function spaceIn(
  { free: { largest } }: Pick<Slot, 'free'>,
  growing: Growing,
  bed: Pick<Bed, 'shape'>,
  quantity: Quantity = {},
): Space {
  if (!largest) return 'none';
  const { crop, variety } = growing;
  const { plants, layout = usualLayout(crop), support } = quantity;
  if (plants && roomForEach(largest, growing, quantity) >= plants) return 'enough';
  const spacing = spacingOf(withVariety(crop, variety), { support });
  if (fitPlants(largest, spacing, layout).tight) return 'tight';
  const enough = Math.min(ROOMY_CM2, area(localBedShape(bed.shape)) * ROOMY_SHARE);
  return plants || area(largest) < enough ? 'little' : 'enough';
}

/** Dates that nobody has done anything about yet. */
export const planned = (plan: Plan, pinned: Pin[] = []): Dated => ({ plan, pinned, actual: {} });

/** A crop with these dates in a bed. */
export function slotFor(
  { crop, variety, method }: CropChoice,
  dated: Dated,
  { bed, neighbours: all, frost, today }: Place,
  { follows, holdDays }: Pick<Slot, 'follows' | 'holdDays'> = { follows: null, holdDays: 0 },
): Slot {
  const neighbours = all.map((n) =>
    follows?.isHurried && follows.neighbours.includes(n) ? { ...n, until: follows.by } : n,
  );
  const ground = groundPeriod({ ...dated, methodId: method.id }, { crop, variety, frost, today });
  const { from, until } = { from: ground?.from ?? today, until: ground?.until ?? null };
  const free = groundIn({ bed, neighbours }, from, until);
  return { dated, from, until, neighbours, free, follows, holdDays };
}

/** What is asked of the first time that a crop can go in. */
export interface Chance {
  /** The next chance is one on or after this day. */
  from: ISODate;
  /** The growing season that it is wanted for. Absent = any. */
  season?: number | undefined;
  /** A place in the bed that somebody pointed at, bed-local. */
  at?: Vec | undefined;
  spaceOf: (slot: Slot) => Space;
}

/**
 * When a crop without a day of its own goes in: at its next chance if it has room enough then, and
 * otherwise as soon as enough ground comes free. That can be too late for the season that it is
 * wanted for. Then it has to do with the best that there is in time. Whoever points at a piece of
 * ground that is free at its next chance means that one, however small it is.
 */
export function firstSlot(
  choice: CropChoice,
  place: Place,
  { from, season, at, spaceOf }: Chance,
): Slot {
  const { frost, today, neighbours } = place;
  const next = slotFor(choice, planned(nextPlan(choice, frost, from)), place);
  const seasonOf = ({ plan }: Pick<Dated, 'plan'>) =>
    seasonFor(choice.crop, { plan, seasonYear: season ?? 0 });
  // The next chance can be for a later season itself, when it is too late for this one.
  const last = season === undefined ? Infinity : Math.max(season, seasonOf(next.dated));
  const rankOf = (slot: Slot) => SPACES.indexOf(spaceOf(slot));
  let [best, rank] = [next, rankOf(next)];
  const { largest } = next.free;
  const isMeant = at && largest && contains(largest, at);
  if (isMeant && spaceOf(next) !== 'tight') return next;
  const comesFree = new Set(neighbours.flatMap(({ until }) => until ?? []));
  for (const day of [...comesFree].filter((date) => date > from).sort()) {
    if (rank === SPACES.length - 1) break;
    const leaving = neighbours.filter((n) => n.until === day);
    // They can only be hurried as far as the slowest of them.
    const soonest = leaving
      .map((n) => n.soonest ?? day)
      .sort()
      .at(-1);
    const gap = planForGap(choice, frost, { from: day, soonest, to: null }, today);
    if (!gap || seasonOf(gap) > last) continue;
    const by = gap.clearBy ?? day;
    const follows = { neighbours: leaving, by, isHurried: gap.clearBy !== null };
    // Planting out goes by the ground, unless the plants would not be ready until after it is free.
    const isTied = (gap.plan.plantOut?.from ?? day) <= (gap.clearBy ? (soonest ?? day) : day);
    const dated = { plan: gap.plan, pinned: isTied ? gap.pinned : [], actual: {} };
    const slot = slotFor(choice, dated, place, { follows, holdDays: gap.holdDays });
    if (rankOf(slot) > rank) [best, rank] = [slot, rankOf(slot)];
  }
  return best;
}
