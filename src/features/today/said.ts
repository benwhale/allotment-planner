/** What Today says when something is saved. */
import {
  comesUpOn,
  dayAhead,
  type Job,
  jobWords,
  midSentence,
  type PlotNames,
} from '@/domain/tasks';
import type { ISODate } from '@/domain/types';

export const doneWords = (title: string): string => `Done: ${midSentence(title)}`;

export const laterWords = (title: string, until: ISODate, today: ISODate): string =>
  `Put off until ${dayAhead(until, today)}: ${midSentence(title)}`;

/** Which of several alike it was: 'Parsnips in Bed 1'. Empty when the title says it. */
export const whereWords = (job: Job, today: ISODate, names: PlotNames): string =>
  jobWords(job, today, names).where;

/** Where to find a job of the user's own that is too far ahead to be among the first ones. */
export function comesUpWords(due: ISODate | undefined, today: ISODate): string {
  if (!due || comesUpOn(due) <= today) return '';
  return `Under “Show more” until ${dayAhead(comesUpOn(due), today)}.`;
}
