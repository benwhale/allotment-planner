import { addDays, daysBetween } from '@/domain/dates';
import type { ISODate, RainReading } from '@/domain/types';

/** A gauge that has stood for longer than this has lost too much to the sun to say much. */
const LONGEST_DAYS = 14;

const datesOf = (readings: readonly RainReading[]) =>
  readings.filter((r) => r.deletedAt === null).map((r) => r.date);

/** When the gauge was probably emptied last: at the reading before today's, or else yesterday. */
export function lastEmptied(readings: readonly RainReading[], today: ISODate): ISODate {
  const last = datesOf(readings)
    .filter((date) => date < today && daysBetween(date, today) <= LONGEST_DAYS)
    .sort()
    .at(-1);
  return last ?? addDays(today, -1);
}

/**
 * The first day whose rain is in the gauge. That is the day it was emptied, unless what it held then
 * was written down for that day.
 */
export function collectingFrom(
  emptied: ISODate,
  readings: readonly RainReading[],
  today: ISODate,
): ISODate {
  return emptied < today && datesOf(readings).includes(emptied) ? addDays(emptied, 1) : emptied;
}
