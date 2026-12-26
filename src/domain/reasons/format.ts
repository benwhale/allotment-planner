/** Dates and counts as people write them. Done by hand so that every device words them the same way. */
import { daysBetween, monthOf, yearOf } from '../dates';
import type { ISODate, WindUnit } from '../types';

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
export const MONTH_NAMES: readonly string[] =
  'January February March April May June July August September October November December'.split(
    ' ',
  );
const WEEKDAYS = 'Monday Tuesday Wednesday Thursday Friday Saturday Sunday'.split(' ');

const month = (date: ISODate) => MONTHS[monthOf(date) - 1] ?? '';
const day = (date: ISODate) => Number(date.slice(8));

/** 'Thursday', for a day of the coming week. */
export function weekdayName(date: ISODate): string {
  // 1 January 2024 was a Monday.
  return WEEKDAYS[((daysBetween('2024-01-01', date) % 7) + 7) % 7] ?? '';
}

/** 'Thu 14 May' */
export const formatDay = (date: ISODate): string =>
  `${weekdayName(date).slice(0, 3)} ${day(date)} ${month(date)}`;

/** 'November', for a sentence that names no day. */
export const monthName = (date: ISODate): string => MONTH_NAMES[monthOf(date) - 1] ?? '';

/** 'Nov '26' */
export function formatMonth(date: ISODate): string {
  return `${month(date)} '${date.slice(2, 4)}`;
}

/** 'early Jul', 'mid Jul' or 'late Jul': as exact as an estimate deserves. */
export function formatAbout(date: ISODate): string {
  const part = day(date) <= 10 ? 'early' : day(date) <= 20 ? 'mid' : 'late';
  return `${part} ${month(date)}`;
}

/** '12 to 26 Mar', '28 Mar to 4 Apr', or 'late Jul to early Oct' when `about` is set. */
export function formatRange(
  { from, to }: { from: ISODate; to: ISODate },
  { about = false } = {},
): string {
  if (about) {
    const [a, b] = [formatAbout(from), formatAbout(to)];
    return a === b && yearOf(from) === yearOf(to) ? a : `${a} to ${b}`;
  }
  const end = `${day(to)} ${month(to)}`;
  if (from === to) return end;
  const sameMonth = yearOf(from) === yearOf(to) && monthOf(from) === monthOf(to);
  return `${day(from)}${sameMonth ? '' : ` ${month(from)}`} to ${end}`;
}

/** 'today', 'tomorrow', 'in 9 days', 'yesterday', '3 days ago' */
export function formatRelative(date: ISODate, today: ISODate): string {
  const days = daysBetween(today, date);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

/** 'garlic, broad beans or leeks'. A comma sets apart what has an 'and' of its own. */
export function listOf(words: readonly string[], joint: 'and' | 'or'): string {
  const last = words.at(-1) ?? '';
  if (words.length < 2) return last;
  const comma = words.some((word) => word.includes(' and ')) ? ',' : '';
  return `${words.slice(0, -1).join(', ')}${comma} ${joint} ${last}`;
}

/** 'every 3 days', 'every week', 'every 2 weeks' */
export function formatEvery(days: number): string {
  if (days % 7 !== 0) return `every ${plural(days, 'day')}`;
  return days === 7 ? 'every week' : `every ${days / 7} weeks`;
}

/** '3 weeks', or '9 days' for a time too short to count in weeks. */
export function formatSpell(days: number): string {
  return days < 14 ? plural(Math.round(days), 'day') : plural(Math.round(days / 7), 'week');
}

/** '5 to 12 days', '5 to 7 weeks', '4 to 6 months' or 'up to 2 weeks': how long something takes. */
export function formatDuration([least, most]: readonly [number, number]): string {
  const [size, unit] = most <= 21 ? [1, 'day'] : most < 120 ? [7, 'week'] : [30.4, 'month'];
  const [from, to] = [Math.round(least / size), Math.round(most / size)];
  if (from === 0) return `up to ${formatSpell(most)}`;
  return from === to ? `about ${plural(to, unit)}` : `${from} to ${plural(to, unit)}`;
}

/** With a capital letter, to begin a sentence. */
export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** The same the other way round, to go on in the middle of a sentence. */
export const small = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

const KM_IN_A_MILE = 1.609344;

/** '31 mph' or '50 km/h' */
export const formatWind = (kmh: number, unit: WindUnit = 'mph'): string =>
  unit === 'mph' ? `${Math.round(kmh / KM_IN_A_MILE)} mph` : `${Math.round(kmh)} km/h`;

/** '1 day', '3 days', '1,200 litres' */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${String(count).replace(/\B(?=(\d{3})+$)/g, ',')} ${count === 1 ? one : many}`;
}

const PARTS: readonly [least: number, words: string][] = [
  [12, 'all'],
  [10, 'most'],
  [9, 'three quarters'],
  [7, 'two thirds'],
  [5, 'half'],
  [4, 'a third'],
  [3, 'a quarter'],
];

/** A number of twelfths of something: 'half of Bed 3', 'a quarter of it', 'a strip of Bed 1'. */
export const formatPart = (twelfths: number, of: string): string =>
  `${PARTS.find(([least]) => twelfths >= least)?.[1] ?? 'a strip'} of ${of}`;

/** How long ago a moment was: "just now", "5 hours ago", "3 days ago". */
export function formatAgo(then: number, now: number): string {
  const minutes = Math.floor((now - then) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${plural(minutes, 'minute')} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${plural(hours, 'hour')} ago`;
  return `${plural(Math.floor(hours / 24), 'day')} ago`;
}
