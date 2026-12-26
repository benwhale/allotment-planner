/** What somebody saw of a crop, sorted into what its forecast counts from and what holds it up. */
import { addDays } from '../dates';
import type { Crop, DateWindow, ISODate, MilestoneKey, Observation } from '../types';
import { later, middleOf } from './estimate';

export type Milestone = NonNullable<Crop['milestones']>[number];

/** These say that the end is near. Nothing is counted forward from them, and nobody is asked. */
const SIGNS_OF_THE_END: readonly MilestoneKey[] = ['bolting', 'cropping-slowing'];

/** What somebody looked for or found is news for a week. After that it is worth asking again. */
export const NEWS_DAYS = 7;

/** What to look for on the way to the first harvest, in the order in which it comes. */
export function milestonesOf({ milestones = [] }: Pick<Crop, 'milestones'>): Milestone[] {
  return milestones
    .filter(({ key }) => !SIGNS_OF_THE_END.includes(key))
    .sort((a, b) => middleOf(b.daysToFirstHarvest) - middleOf(a.daysToFirstHarvest));
}

/** The first day on which a milestone was seen. Null while it was not. */
export function firstSeen(observations: readonly Observation[], key: MilestoneKey): ISODate | null {
  const dates = observations
    .filter((o) => o.milestone === key && !o.notYet)
    .map(({ date }) => date);
  return dates.sort().at(0) ?? null;
}

/** The last day on which somebody looked for a milestone and did not find it. */
export function lastMissed(
  observations: readonly Observation[],
  key: MilestoneKey,
): ISODate | null {
  const dates = observations.filter((o) => o.milestone === key && o.notYet).map((o) => o.date);
  return dates.sort().at(-1) ?? null;
}

/** When a milestone is due that is still to come. Whoever looked for it in vain puts it back. */
export function dueAfterLooking(
  due: DateWindow,
  observations: readonly Observation[],
  key: MilestoneKey,
): DateWindow {
  const missed = lastMissed(observations, key);
  if (!missed) return due;
  return {
    from: later(due.from, addDays(missed, 1)),
    to: later(due.to, addDays(missed, NEWS_DAYS)),
  };
}

/** The latest observation that says something about a field. Of two on one day, the later entry. */
export function latestWith<K extends 'readiness' | 'vigour' | 'heightCm'>(
  observations: readonly Observation[],
  field: K,
  since: ISODate | null,
): (Observation & Record<K, NonNullable<Observation[K]>>) | null {
  const found = observations
    .filter((o) => o[field] !== undefined && (since === null || o.date >= since))
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .at(-1);
  return (found as (Observation & Record<K, NonNullable<Observation[K]>>) | undefined) ?? null;
}
