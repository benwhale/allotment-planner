/** Turns "weeks from the frost date" and 'MM-DD' into real dates for one plot and one year. */
import { addDays, addWeeks, onYear, yearOf } from '../dates';
import type { Cover, CropMethod, DateWindow, FrostDates, ISODate } from '../types';

/**
 * The climate that calendar dates in the research were written for: Somerset, where growers call
 * mid May safe and look out for frost from mid October (docs/research/02 §1.3). On the weather
 * record those are the dates of ground frost, one year in ten. Air frost ends a week or two sooner
 * and usually starts a month later, so counting from that sows too early and too late.
 */
const REFERENCE = {
  lastMedian: '04-20',
  lastSafe: '05-05',
  lastGrassSafe: '05-15',
  firstSafe: '10-15',
  firstMedian: '11-15',
};

/** Frost dates to plan with before the plot has any of its own. */
export function referenceFrost(year: number): FrostDates {
  return {
    lastMedian: onYear(REFERENCE.lastMedian, year),
    lastSafe: onYear(REFERENCE.lastSafe, year),
    lastGrassSafe: onYear(REFERENCE.lastGrassSafe, year),
    firstSafe: onYear(REFERENCE.firstSafe, year),
    firstMedian: onYear(REFERENCE.firstMedian, year),
    source: 'default',
  };
}

/** The same frost dates moved to another year. A first frost can fall after new year. */
export function frostInYear(frost: FrostDates, year: number): FrostDates {
  const base = yearOf(frost.lastSafe);
  const move = (date: ISODate) => onYear(date.slice(5), year + yearOf(date) - base);
  return {
    ...frost,
    lastMedian: move(frost.lastMedian),
    lastSafe: move(frost.lastSafe),
    lastGrassSafe: move(frost.lastGrassSafe),
    firstSafe: move(frost.firstSafe),
    firstMedian: move(frost.firstMedian),
  };
}

/**
 * How many days a cover gains at each end of the season. Growers and suppliers quote four to six
 * weeks for an unheated tunnel; these are the cautious end, because a tunnel is little warmer than
 * outside on a clear night.
 */
const COVER_GAIN_DAYS: Record<Cover, number> = {
  open: 0,
  mesh: 0,
  fleece: 7,
  cloche: 14,
  coldframe: 14,
  polytunnel: 28,
  greenhouse: 28,
};

/** Frost dates as a crop under a cover meets them: pass the result instead of the plot's own. */
export function frostUnderCover(frost: FrostDates, cover: Cover): FrostDates {
  const days = COVER_GAIN_DAYS[cover];
  if (days === 0) return frost;
  return {
    ...frost,
    lastMedian: addDays(frost.lastMedian, -days),
    lastSafe: addDays(frost.lastSafe, -days),
    lastGrassSafe: addDays(frost.lastGrassSafe, -days),
    firstSafe: addDays(frost.firstSafe, days),
    firstMedian: addDays(frost.firstMedian, days),
  };
}

/** A window in weeks from the method's anchor: the end of ground frosts, or their start. */
export function weeksWindow(
  method: CropMethod,
  [from, to]: readonly [number, number],
  frost: FrostDates,
  year: number,
): DateWindow {
  const { firstSafe, lastGrassSafe } = frostInYear(frost, year);
  const base = method.anchor === 'first-frost' ? firstSafe : lastGrassSafe;
  return { from: addWeeks(base, from), to: addWeeks(base, to) };
}

/** A 'MM-DD' window that opens in `year` and may close in the next. */
export function yearlyWindow([from, to]: readonly [string, string], year: number): DateWindow {
  return { from: onYear(from, year), to: onYear(to, from <= to ? year : year + 1) };
}

export const earlier = (a: ISODate, b: ISODate): ISODate => (a <= b ? a : b);
export const later = (a: ISODate, b: ISODate): ISODate => (a >= b ? a : b);
