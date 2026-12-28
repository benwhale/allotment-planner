/** What Today says when something is saved. */
import { cropNoun } from '@/domain/schedule';
import {
  comesUpOn,
  dayAhead,
  type Job,
  jobWords,
  midSentence,
  type PlotNames,
} from '@/domain/tasks';
import type { Crop, ISODate, Planting } from '@/domain/types';

/** For something that can be found again there. */
export const IN_SETTINGS = 'You can bring it back in Settings, under Jobs for the month.';

export const doneWords = (title: string): string => `Done: ${midSentence(title)}`;

/** For a crop that failed. */
export const nothingWords = (crop: Crop): string => `Nothing came of the ${cropNoun(crop)}`;

/** The page of a crop that is gone says what could take its place. */
export const seeSpace = (
  planting: Pick<Planting, 'id' | 'bedId'> | undefined,
  navigate: (to: string) => unknown,
) =>
  planting?.bedId
    ? {
        label: 'What could go there?',
        run: () => void navigate(`/planting/${encodeURIComponent(planting.id)}`),
      }
    : undefined;

/** 'Put off until April: turn the compost' */
export const showAgainWords = (title: string, when: string): string =>
  `Put off until ${when}: ${midSentence(title)}`;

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
