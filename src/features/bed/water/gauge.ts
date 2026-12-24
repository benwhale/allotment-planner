import { addDays, dateInZone, daysBetween } from '@/domain/dates';
import type { ISODate, RainReading } from '@/domain/types';

/** A gauge that has stood for longer than this has lost too much to the sun to say much. */
const LONGEST_DAYS = 14;

const datesOf = (readings: readonly RainReading[]) => readings.map((r) => r.date).sort();

/**
 * The rain that is written down, with today's reading apart from the older ones. A reading is a row
 * for each day since the gauge was emptied. Another one on the same day takes the place of them all.
 */
export function readingsOf(
  readings: readonly RainReading[],
  today: ISODate,
  timeZone: string,
): { todays: RainReading[]; older: RainReading[] } {
  const live = readings.filter((r) => r.deletedAt === null);
  const isTodays = (r: RainReading) => dateInZone(r.createdAt, timeZone) === today;
  return { todays: live.filter(isTodays), older: live.filter((r) => !isTodays(r)) };
}

/** What a reading came to, which its rows share between them. */
export const totalOf = (readings: readonly RainReading[]): number =>
  Math.round(readings.reduce((sum, r) => sum + r.mm, 0) * 10) / 10;

/**
 * When the gauge was emptied: what today's reading says, or else probably at the one before it, or
 * yesterday.
 */
export function lastEmptied(
  todays: readonly RainReading[],
  older: readonly RainReading[],
  today: ISODate,
): ISODate {
  const [first] = datesOf(todays);
  const before = datesOf(older).at(-1);
  if (first) return before === addDays(first, -1) ? before : first;
  return before && daysBetween(before, today) <= LONGEST_DAYS ? before : addDays(today, -1);
}

/**
 * The first day whose rain is in the gauge. That is the day it was emptied, unless what it held then
 * was written down for that day.
 */
export const collectingFrom = (emptied: ISODate, older: readonly RainReading[]): ISODate =>
  datesOf(older).includes(emptied) ? addDays(emptied, 1) : emptied;
