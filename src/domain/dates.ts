/** Arithmetic on 'YYYY-MM-DD' strings. Works in UTC, so clock changes never shift a day. */
import type { DateWindow, ISODate, MonthDay } from './types';

const DAY_MS = 86_400_000;

export const DEFAULT_TIME_ZONE = 'Europe/London';

// A plan asks about the same few hundred days many thousands of times, so each is worked out once.
const momentOf = new Map<ISODate, number>();
const dateOf = new Map<number, ISODate>();

function toUtc(date: ISODate): number {
  let ms = momentOf.get(date);
  if (ms === undefined) {
    ms = Date.parse(`${date}T00:00:00Z`);
    momentOf.set(date, ms);
  }
  return ms;
}

function fromUtc(ms: number): ISODate {
  let date = dateOf.get(ms);
  if (date === undefined) {
    date = new Date(ms).toISOString().slice(0, 10);
    dateOf.set(ms, date);
  }
  return date;
}

/** A format takes far longer to make than to use, and nearly every component asks for today. */
const formats = new Map<string, Intl.DateTimeFormat>();

function formatIn(timeZone: string): Intl.DateTimeFormat {
  const known = formats.get(timeZone);
  if (known) return known;
  const made = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  formats.set(timeZone, made);
  return made;
}

/** The calendar date in a time zone at a moment. The caller supplies the clock. */
export function dateInZone(epochMs: number, timeZone: string = DEFAULT_TIME_ZONE): ISODate {
  const parts = formatIn(timeZone).formatToParts(epochMs);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function addDays(date: ISODate, days: number): ISODate {
  return fromUtc(toUtc(date) + Math.round(days) * DAY_MS);
}

/** Whichever of two days is the later one. */
export const laterOf = (a: ISODate, b: ISODate): ISODate => (a > b ? a : b);

export function addWeeks(date: ISODate, weeks: number): ISODate {
  return addDays(date, weeks * 7);
}

/** Days from a to b; positive when b is later. */
export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((toUtc(b) - toUtc(a)) / DAY_MS);
}

export function yearOf(date: ISODate): number {
  return Number(date.slice(0, 4));
}

/** 1 to 12. */
export function monthOf(date: ISODate): number {
  return Number(date.slice(5, 7));
}

/** 1 for 1 January. */
export function dayOfYear(date: ISODate): number {
  return daysBetween(`${date.slice(0, 4)}-01-01`, date) + 1;
}

/** 29 February becomes 28 February outside leap years. */
export function onYear(monthDay: MonthDay, year: number): ISODate {
  const y = String(year).padStart(4, '0');
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return monthDay === '02-29' && !isLeap ? `${y}-02-28` : `${y}-${monthDay}`;
}

/** Whether a date falls in a yearly window, which may run over new year ('11-01' to '02-28'). */
export function inYearlyWindow(date: ISODate, [from, to]: readonly [MonthDay, MonthDay]): boolean {
  const day = date.slice(5);
  return from <= to ? day >= from && day <= to : day >= from || day <= to;
}

/** So few days at either end of a window do not make it that month's. */
const FEW_DAYS = 6;
/** What runs for this long leaves no month out. */
const ALL_YEAR_DAYS = 350;

/** The months, from 1 to 12, that a seed packet would print for a window, if there is one. */
export function monthsIn(window: DateWindow | undefined): number[] {
  if (!window) return [];
  const { from, to } = window;
  const length = daysBetween(from, to);
  if (length >= ALL_YEAR_DAYS) return Array.from({ length: 12 }, (_, i) => i + 1);
  const margin = Math.min(FEW_DAYS, Math.floor(length / 2));
  const last = monthOf(addDays(to, -margin));
  const months = [monthOf(addDays(from, margin))];
  while (months.at(-1) !== last) months.push(((months.at(-1) ?? last) % 12) + 1);
  return months;
}
