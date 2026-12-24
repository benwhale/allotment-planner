/** What Today says when something is saved. */
import { addDays } from '@/domain/dates';
import { formatDay } from '@/domain/reasons';
import type { ISODate } from '@/domain/types';

/** Titles start with a verb. An abbreviation keeps its capitals. */
export const inside = (title: string): string =>
  /^\p{Lu}\p{Ll}/u.test(title) ? title.charAt(0).toLowerCase() + title.slice(1) : title;

export const doneWords = (title: string): string => `Done: ${inside(title)}`;

export const laterWords = (title: string, until: ISODate, today: ISODate): string =>
  `Put off until ${until === addDays(today, 1) ? 'tomorrow' : formatDay(until)}: ${inside(title)}`;
