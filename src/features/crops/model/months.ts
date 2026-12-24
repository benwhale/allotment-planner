/** Months as they are printed on the back of a seed packet, and as dates. */
import { addDays, daysBetween, monthOf, onYear } from '@/domain/dates';
import type { DateWindow, MonthDay } from '@/domain/types';

export const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' ',
  );

const after = (month: number) => (month % 12) + 1;

/** Months that follow one another, as spells: 11, 12, 1 and 5 are November to January, and May. */
export function spellsOf(months: readonly number[]): [first: number, last: number][] {
  const chosen = new Set(months);
  if (chosen.size === 12) return [[1, 12]];
  const starts = [...chosen].filter((m) => !chosen.has(((m + 10) % 12) + 1)).sort((a, b) => a - b);
  return starts.map((first) => {
    let last = first;
    while (chosen.has(after(last))) last = after(last);
    return [first, last];
  });
}

const two = (n: number) => String(n).padStart(2, '0');
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** From the first day of a spell to its last. */
export const datesOf = ([first, last]: readonly [number, number]): [MonthDay, MonthDay] => [
  `${two(first)}-01`,
  `${two(last)}-${two(DAYS[last - 1] ?? 28)}`,
];

/** Dates that come round every year, as those that open in one year. They may run over new year. */
export const yearlyWindow = (
  [from, to]: readonly [MonthDay, MonthDay],
  year: number,
): DateWindow => ({ from: onYear(from, year), to: onYear(to, from <= to ? year : year + 1) });

/** So few days at either end of a window do not make it that month's. */
const FEW_DAYS = 6;
/** What runs for this long leaves no month out. */
const ALL_YEAR_DAYS = 350;

/** The months that a packet would print for a window, if there is one. */
export function monthsIn(window: DateWindow | undefined): number[] {
  if (!window) return [];
  const { from, to } = window;
  const length = daysBetween(from, to);
  if (length >= ALL_YEAR_DAYS) return MONTHS.map((_, i) => i + 1);
  const margin = Math.min(FEW_DAYS, Math.floor(length / 2));
  const last = monthOf(addDays(to, -margin));
  const months = [monthOf(addDays(from, margin))];
  while (months.at(-1) !== last) months.push(after(months.at(-1) ?? last));
  return months;
}

/** The same for dates that come round every year, such as a harvest season. */
export const monthsOf = ([from, to]: readonly [MonthDay, MonthDay]): number[] =>
  monthsIn(yearlyWindow([from, to], 2026));

const nameOf = (month: number) => MONTHS[month - 1] ?? '';

/** 'May', 'March to April', 'all year' */
export function spellWords([first, last]: readonly [number, number]): string {
  if (after(last) === first) return 'all year';
  return first === last ? nameOf(first) : `${nameOf(first)} to ${nameOf(last)}`;
}

/** 'in May', 'from March to April', 'all year' */
export function inMonths(spell: readonly [number, number]): string {
  const words = spellWords(spell);
  if (words === 'all year') return words;
  return spell[0] === spell[1] ? `in ${words}` : `from ${words}`;
}

/** 'June to September', 'March, and August to September', 'all year' */
export const monthWords = (months: readonly number[]): string =>
  spellsOf(months).map(spellWords).join(', and ');
