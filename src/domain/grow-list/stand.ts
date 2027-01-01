/** How a crop would stand in a bed: when each of its sowings goes in, and the ground they share. */
import { daysBetween } from '../dates';
import {
  asPlanned,
  type CropChoice,
  firstStage,
  isDate,
  midpoint,
  successionPlan,
} from '../schedule';
import type { Crop, CropMethod, DateWindow, FrostDates, ISODate } from '../types';
import type { Warmth } from '../weather/warmth';
import { type Dates, isTooLate } from './index';
import {
  type Chance,
  type Dated,
  firstSlot,
  groundIn,
  type Place,
  planned,
  type Slot,
  type Space,
  slotFor,
} from './slot';

/** How often a crop is sown, and how many times in all. */
export interface Repeat {
  /** Days between the pickings. Where warmth is not known, the sowings are as far apart. */
  everyDays: number;
  times: number;
}

/** How often to sow a crop again and how many times, as a first suggestion. */
export function usualRepeat({ succession }: Pick<Crop, 'succession'>): Repeat {
  const { intervalDays = 21, maxSowings = 4 } = succession ?? {};
  return { everyDays: intervalDays, times: Math.min(4, maxSowings) };
}

/** Closer together than this, sowings cannot be asked for. */
export const LEAST_DAYS = 3;

type Sown = Pick<Dates, 'plan'> & Partial<Dates>;

/** Whether repeat sowings are spaced by warmth, so that it is the pickings that come evenly. */
export const isSpacedByWarmth = (sowings: readonly Sown[]): boolean =>
  sowings.length > 1 && sowings.some(({ pinned = [] }) => !pinned.every(isDate));

/**
 * How many days there are between repeat sowings, or between their pickings where they are spaced by
 * those. Undefined when there are no two of them.
 */
export function daysApart(sowings: readonly Sown[], method: CropMethod): number | undefined {
  const middle = (when: DateWindow | undefined) => (when ? midpoint(when) : []);
  const starts = isSpacedByWarmth(sowings)
    ? sowings.flatMap(({ plan }) => middle(plan.firstHarvest))
    : sowings.flatMap(({ plan }) => plan[firstStage(method)]?.from ?? []);
  const [first = '', last = first] = [starts[0], starts.at(-1)];
  if (starts.length < 2) return undefined;
  return Math.max(LEAST_DAYS, Math.round(daysBetween(first, last) / (starts.length - 1)));
}

/** What is asked of the times that a crop is in a bed. */
export interface Timing extends Chance {
  /** The first sowing has these dates. Absent = those that it had, or else at its next chance. */
  dated?: Dated | undefined;
  /** The dates that its sowings have, which stay as they are until it is too late for them here. */
  kept?: readonly Dates[] | undefined;
  /** Sow the same again later. Absent = once. */
  repeat?: Repeat | undefined;
}

export interface Stand {
  /** All of its sowings together, with the ground that is free for the whole of that time. */
  whole: Slot;
  /** One or more, the first of them first. */
  sowings: Slot[];
  /** How much ground they have, for what is asked of it. */
  space: Space;
}

export function standIn(
  choice: CropChoice,
  place: Place,
  { dated, kept = [], repeat, ...chance }: Timing,
): Stand {
  const isLate = kept[0] !== undefined && isTooLate(choice, kept[0], place.frost, place.today);
  const before = isLate ? [] : kept.map((dates) => keptIn(choice, dates, place));
  const settled = dated ?? before[0];
  const first = settled ? slotFor(choice, settled, place) : firstSlot(choice, place, chance);
  const { frost, warmth } = place;
  const apart = daysApart(isLate ? [] : kept, choice.method);
  const all = repeated(first.dated, { choice, frost, warmth, before, apart, repeat });
  const sowings = all.map((one) => slotFor(choice, one, place));
  const whole = together(first, sowings, place);
  return { whole, sowings, space: chance.spaceOf(whole) };
}

/** Dates that stay, with those that follow from them as they are in this bed. */
function keptIn(
  { crop, variety, method }: CropChoice,
  { plan, pinned }: Dates,
  { frost, today }: Place,
): Dated {
  const stored = { plan, pinned, actual: {}, methodId: method.id };
  const due = asPlanned(stored, { crop, variety, frost, today });
  // What the user set stays as it was set, also while something else is in its way.
  const own = pinned
    .filter(isDate)
    .flatMap(({ stage }) => (plan[stage] ? [[stage, plan[stage]]] : []));
  return planned({ ...due, ...Object.fromEntries(own) }, [...pinned]);
}

/** With the repeat sowings, as many as were asked for and the season has time for. */
export function repeated(
  first: Dated,
  {
    choice,
    frost,
    warmth,
    before,
    apart,
    repeat,
  }: {
    choice: CropChoice;
    frost: FrostDates;
    warmth?: Warmth | null | undefined;
    /** Those that have dates already, and how far apart those are. */
    before: readonly Dated[];
    apart?: number | undefined;
    repeat: Repeat | undefined;
  },
): Dated[] {
  const start = first.plan[firstStage(choice.method)]?.from;
  if (!repeat || !start) return [first];
  const { everyDays, times } = repeat;
  // Some can have dates already. The first can also have been done, or be tied to the day that the
  // ground comes free.
  const isFixed = first.pinned.length > 0 || Object.keys(first.actual).length > 0;
  // Once they are to be further apart than they were, or closer together, only the first stays.
  const kept = before.slice(0, (apart ?? everyDays) === everyDays ? times : 1);
  const known = kept.length > 0 ? kept : isFixed ? [first] : [];
  const last = kept.length > 1 ? (kept.at(-1) as Dated) : first;
  const { sowings } = successionPlan(choice, frost, {
    // More of those that there are go on from the last of them, in the same way.
    firstSow: last.plan[firstStage(choice.method)]?.from ?? start,
    intervalDays: everyDays,
    count: times - Math.max(0, kept.length - 1),
    warmth: kept.length > 1 && !isSpacedByWarmth(kept) ? null : warmth,
    first: last,
  });
  const [begun, ...rest] = sowings;
  const others = rest.map(({ plan, pinned }) => planned(plan, pinned));
  if (kept.length > 1) return [...kept, ...others];
  // One that is sown again is picked when the warmth says, as the others are.
  if (begun && (others.length > 0 || known.length === 0)) {
    return [{ ...first, plan: begun.plan, pinned: begun.pinned }, ...others];
  }
  return known;
}

function together(first: Slot, sowings: readonly Slot[], { bed }: Place): Slot {
  if (sowings.length < 2) return first;
  const { neighbours } = first;
  const from = sowings.map((s) => s.from).sort()[0] as ISODate;
  const ends = sowings.map((s) => s.until);
  const until = ends.includes(null) ? null : (ends.sort().at(-1) as ISODate);
  return { ...first, from, until, free: groundIn({ bed, neighbours }, from, until) };
}
