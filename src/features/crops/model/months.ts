/** Months as they are printed on the back of a seed packet, and as dates. */
import { monthsIn, onYear } from '@/domain/dates';
import { MONTH_NAMES, type Spell } from '@/domain/reasons';
import type { DateWindow, MonthDay } from '@/domain/types';

export const MONTHS = MONTH_NAMES;

const two = (n: number) => String(n).padStart(2, '0');
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** From the first day of a spell to its last. */
export const datesOf = ([first, last]: Spell): [MonthDay, MonthDay] => [
  `${two(first)}-01`,
  `${two(last)}-${two(DAYS[last - 1] ?? 28)}`,
];

/** Dates that come round every year, as those that open in one year. They may run over new year. */
export const yearlyWindow = (
  [from, to]: readonly [MonthDay, MonthDay],
  year: number,
): DateWindow => ({ from: onYear(from, year), to: onYear(to, from <= to ? year : year + 1) });

/** The months of dates that come round every year, such as a harvest season. */
export const monthsOf = ([from, to]: readonly [MonthDay, MonthDay]): number[] =>
  monthsIn(yearlyWindow([from, to], 2026));
