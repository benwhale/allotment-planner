/** A year as a line of twelve equal months, for whatever is drawn along one. */
import { addDays, daysBetween, monthOf, yearOf } from '../domain/dates';
import type { DateWindow, ISODate } from '../domain/types';

export const MONTH_LETTERS = 'JFMAMJJASOND'.split('');

/** The first day of the month that a day is in, and of the one after it. */
function monthAround(date: ISODate): [ISODate, ISODate] {
  const first = `${date.slice(0, 8)}01`;
  return [first, `${addDays(first, 32).slice(0, 8)}01`];
}

/** Where a day stands in its year, from 0 to 1. */
export function shareOfYear(date: ISODate): number {
  const [first, next] = monthAround(date);
  const share = daysBetween(first, date) / daysBetween(first, next);
  return (monthOf(date) - 1 + share) / 12;
}

/** Where a day stands along a year that need not be its own: below 0 before it, 1 or more after. */
export const alongYear = (date: ISODate, year: number): number =>
  yearOf(date) - year + shareOfYear(date);

/** The day at that place in a year. */
export function dayAtShare(year: number, share: number): ISODate {
  const months = Math.min(1, Math.max(0, share)) * 12;
  const month = Math.min(11, Math.floor(months));
  const first = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const length = daysBetween(...monthAround(first));
  return addDays(first, Math.min(length - 1, Math.floor((months - month) * length)));
}

/** The parts of the year that a window covers: two when it runs over the new year. */
export function yearSpans({ from, to }: DateWindow): [number, number][] {
  if (daysBetween(from, to) >= 365) return [[0, 1]];
  const start = shareOfYear(from);
  // The last day counts in full, and the end of December is the end of the year.
  const end = to.endsWith('-12-31') ? 1 : shareOfYear(addDays(to, 1));
  if (yearOf(from) === yearOf(to)) return [[start, end]];
  return [
    [0, end],
    [start, 1],
  ];
}

export const percent = (share: number) => `${Math.round(share * 1e4) / 100}%`;

/**
 * The nearest day in a year that is whole weeks away from `from`, which is today as a rule: so today
 * itself is always one of the days that can be picked.
 */
export function nearestWeek(date: ISODate, from: ISODate): ISODate {
  const day = addDays(from, Math.round(daysBetween(from, date) / 7) * 7);
  if (yearOf(day) === yearOf(date)) return day;
  return addDays(day, day < date ? 7 : -7);
}

/** All such days of the year that `date` is in: the first of them, and how many weeks it is on. */
export function weekOfYear(date: ISODate, from: ISODate): { first: ISODate; week: number } {
  const first = nearestWeek(`${yearOf(date)}-01-01`, from);
  return { first, week: Math.round(daysBetween(first, date) / 7) };
}

/** The Mondays of a year. */
export function weekStartsIn(year: number): ISODate[] {
  // 5 January 1970 was a Monday.
  const first = `${year}-01-01`;
  const sinceMonday = ((daysBetween('1970-01-05', first) % 7) + 7) % 7;
  const monday = addDays(first, (7 - sinceMonday) % 7);
  return Array.from({ length: 53 }, (_, i) => addDays(monday, i * 7)).filter(
    (day) => yearOf(day) === year,
  );
}
