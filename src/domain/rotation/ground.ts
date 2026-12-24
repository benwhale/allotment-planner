/** When plantings are in the ground, going by what was logged and then by what was planned. */
import { daysBetween, monthOf, yearOf } from '../dates';
import type { Crop, ISODate, Planting } from '../types';

/**
 * When a planting takes up ground in its bed: what happened if known, otherwise what is planned.
 * A crop raised elsewhere (indoors, or in a seedbed) starts when it is planted out. A perennial
 * stays until it is cleared, however often it is picked.
 */
export function groundSpan(
  { plan, actual }: Pick<Planting, 'plan' | 'actual'>,
  crop?: Pick<Crop, 'lifecycle'>,
): { from: ISODate | null; to: ISODate | null } {
  const picked = crop?.lifecycle !== 'perennial';
  return {
    from:
      actual.plantOut ?? plan.plantOut?.from ?? actual.sowDirect ?? plan.sowDirect?.from ?? null,
    to:
      actual.clear ??
      (picked ? actual.lastHarvest : undefined) ??
      plan.clear?.to ??
      (picked ? plan.lastHarvest?.to : undefined) ??
      null,
  };
}

/** Days from March to October of a year that fall within a span. */
function growingDays(from: ISODate, to: ISODate, year: number): number {
  const [start, end] = [`${year}-03-01`, `${year}-11-01`];
  return Math.max(0, daysBetween(from > start ? from : start, to < end ? to : end));
}

/**
 * The growing season that an annual or biennial mostly used, which is what a rotation counts by.
 * That is the harvest year (`Planting.seasonYear`) for nearly everything, garlic planted in October
 * included. Broccoli planted in June and picked the next April belongs to the year it was planted,
 * so that potatoes can follow it and the next brassicas come three years after it, as in the RHS
 * plans.
 */
export function growingSeason(
  { from, to }: { from: ISODate | null; to?: ISODate | null | undefined },
  seasonYear: number,
): number {
  if (!from) return seasonYear;
  const before = to
    ? growingDays(from, to, seasonYear - 1) > growingDays(from, to, seasonYear)
    : seasonAfter(from) < seasonYear;
  return before ? seasonYear - 1 : seasonYear;
}

/** The first growing season for something planted on a date. September is too late for this one. */
export const seasonAfter = (date: ISODate) => yearOf(date) + (monthOf(date) > 8 ? 1 : 0);

/** The day a planting was logged as going in the ground. Pricking out does not count. */
export const wentInOn = ({ plan, actual }: Planting): ISODate | undefined =>
  actual.plantOut ?? (plan.plantOut ? undefined : actual.sowDirect);

/** The day a planting was due in the ground, or went in if that was sooner. */
export function dueInOn(planting: Planting): ISODate | null {
  const planned = groundSpan({ plan: planting.plan, actual: {} }).from;
  const logged = wentInOn(planting) ?? null;
  return [planned, logged].filter((day) => day !== null).sort()[0] ?? null;
}

/** A planned crop with nothing logged is taken as late up to here, and as planted after it. */
const LATE_DAYS = 60;

export type GroundUse =
  | { state: 'gone' }
  /** Still to go in, today at the soonest. */
  | { state: 'coming'; from: ISODate; to: ISODate | null }
  /**
   * In the bed. Null = nobody knows when. `to` can be in the past, for a crop that should be over
   * but that nobody has logged as cleared.
   */
  | { state: 'in'; from: ISODate | null; to: ISODate | null };

/** What a planting that has not failed is doing in its bed on a day. */
export function groundUseOn(day: ISODate, planting: Planting, crop: Crop): GroundUse {
  const { actual, seasonYear } = planting;
  const { from, to } = groundSpan(planting, crop);
  if (actual.clear && actual.clear <= day) return { state: 'gone' };
  const isKnown = to !== null || from === null || crop.lifecycle === 'perennial';
  if (!isKnown && day >= surelyGone(from, seasonYear)) return { state: 'gone' };
  const start = wentInOn(planting);
  if (start) return { state: start <= day ? 'in' : 'coming', from: start, to };
  if (!from)
    return isUndatedGrowing(planting, crop, day) ? { state: 'in', from, to } : { state: 'gone' };
  if (daysBetween(from, day) <= LATE_DAYS)
    return { state: 'coming', from: from > day ? from : day, to };
  return !to || to >= day ? { state: 'in', from, to } : { state: 'gone' };
}

/**
 * Nobody logs everything. A crop with no end date is taken as gone by the summer after its season,
 * because leeks and roots can stand all winter, or by October if it stood the winter before that.
 */
function surelyGone(from: ISODate, seasonYear: number): ISODate {
  const season = growingSeason({ from }, seasonYear);
  return yearOf(from) < season ? `${season}-10-01` : `${season + 1}-06-01`;
}

/** Crops that were there before the app was have no dates. They count until the next spring. */
function isUndatedGrowing({ seasonYear }: Planting, crop: Crop, day: ISODate): boolean {
  const year = yearOf(day);
  if (crop.lifecycle === 'perennial') return seasonYear <= year;
  return seasonYear === year || (seasonYear === year - 1 && monthOf(day) <= 4);
}

/** When a season is over for a crop of which nobody knows the day it went. */
export const seasonEnd = (season: number): ISODate => `${season}-10-31`;

/**
 * Whether nothing is known of a crop but the year it grew in. Those that were there before the app
 * are kept like that, as cleared at the end of their season, so that the rotation counts them.
 */
export function isOnlyAYear({
  plan,
  actual,
  seasonYear,
}: Pick<Planting, 'plan' | 'actual' | 'seasonYear'>): boolean {
  const known = [...Object.keys(plan), ...Object.keys(actual)];
  return known.join() === 'clear' && actual.clear === seasonEnd(seasonYear);
}
