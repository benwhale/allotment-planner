import { type Repo, repo } from '@/db';
import { addDays } from '@/domain/dates';
import type { ISODate, TaskState } from '@/domain/types';
import { PUT_OFF_KEY, SOON_DAYS } from './model/today';

/** Says no more about free ground on Today for two weeks. */
export async function putOff(
  today: ISODate,
  taskStates: readonly TaskState[],
  on: { repo: Repo } = { repo },
): Promise<number | null> {
  const known = taskStates.find(({ taskKey }) => taskKey === PUT_OFF_KEY);
  const next = {
    taskKey: PUT_OFF_KEY,
    state: 'snoozed',
    until: addDays(today, SOON_DAYS),
  } as const;
  const { historyId } = await on.repo.transaction('Free ground put off', async (tx) => {
    if (known) await tx.update('taskStates', known.id, next);
    else await tx.add('taskStates', next);
  });
  return historyId;
}
