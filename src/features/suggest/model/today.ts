/** Which suggestions are worth a place on Today, and for how long they are put off. */
import { addDays } from '@/domain/dates';
import type { BedSuggestion, FilledGap } from '@/domain/suggest';
import type { ISODate, TaskState } from '@/domain/types';

/** A bed is about to be empty when it is by then, and a crop can go in now if it can by then. */
export const SOON_DAYS = 14;
const MOST = 2;

export const PUT_OFF_KEY = 'gaps';

export const isPutOff = (taskStates: readonly TaskState[], today: ISODate): boolean =>
  taskStates.some(
    ({ taskKey, state, until }) =>
      taskKey === PUT_OFF_KEY && state === 'snoozed' && until !== undefined && until > today,
  );

/** The best for each of two beds, or two for the only one that has ground free. */
export function forToday(gaps: readonly FilledGap[], today: ISODate): BedSuggestion[] {
  const last = addDays(today, SOON_DAYS);
  const now = gaps
    .map(({ fillers }) => fillers.filter(({ window: { from } }) => from <= last))
    .filter((fillers) => fillers.length > 0);
  const [only] = now;
  if (now.length === 1 && only) return only.slice(0, MOST);
  const chosen: BedSuggestion[] = [];
  // The bed that gains most goes first. The same crop twice would be one suggestion, so the next bed
  // has the best on its own list that is not there yet.
  const inOrder = now.toSorted(([a], [b]) => (b?.score ?? 0) - (a?.score ?? 0));
  for (const fillers of inOrder) {
    const next = fillers.find(({ cropId }) => !chosen.some((one) => one.cropId === cropId));
    if (next && chosen.length < MOST) chosen.push(next);
  }
  return chosen;
}
