/** Months as they are printed on the back of a seed packet, and as dates. */
import { addDays, daysBetween, monthOf } from '@/domain/dates';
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

/** So few days at either end of a window do not make it that month's. */
const FEW_DAYS = 6;
/** What runs for this long leaves no month out. */
const ALL_YEAR_DAYS = 350;

/** The months that a packet would print for a window. */
export function monthsIn({ from, to }: DateWindow): number[] {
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
  monthsIn({ from: `2026-${from}`, to: `${from <= to ? 2026 : 2027}-${to}` });

/** 'June to September', 'March, and August to September', 'all year' */
export function monthWords(months: readonly number[]): string {
  const spells = spellsOf(months);
  if (new Set(months).size === 12) return 'all year';
  return spells
    .map(([first, last]) =>
      first === last ? MONTHS[first - 1] : `${MONTHS[first - 1]} to ${MONTHS[last - 1]}`,
    )
    .join(', and ');
}
