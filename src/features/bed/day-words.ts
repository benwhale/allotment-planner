import { addDays, yearOf } from '@/domain/dates';
import { formatDay } from '@/domain/reasons';
import type { ISODate } from '@/domain/types';

/** After a verb: 'today', 'yesterday', 'on Thu 14 May', 'on Sat 14 Nov 2026' in another year. */
export function dayWords(date: ISODate, today: ISODate): string {
  if (date === today) return 'today';
  if (date === addDays(today, -1)) return 'yesterday';
  const year = yearOf(date) === yearOf(today) ? '' : ` ${yearOf(date)}`;
  return `on ${formatDay(date)}${year}`;
}
