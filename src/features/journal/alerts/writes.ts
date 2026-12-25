/** What the user decides about a warning. Each is one step that can be undone. */
import { type Repo, repo } from '@/db';
import { latestDecisions } from '@/domain/tasks';
import type { ISODate, TaskState } from '@/domain/types';

type Decision = Pick<TaskState, 'state' | 'until' | 'doneAt'>;

/** There is one record for each job, with the latest word on it. */
export async function decide(
  label: string,
  taskKeys: readonly string[],
  { state, until, doneAt }: Decision,
  taskStates: readonly TaskState[],
  /** Beds whose mesh is off, which is written down so that they count as open to the next pest. */
  uncovered: { bedIds: readonly string[]; date: ISODate } | null = null,
  on: { repo: Repo } = { repo },
): Promise<number | null> {
  const known = latestDecisions(taskStates);
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    for (const taskKey of taskKeys) {
      const before = known.get(taskKey);
      const row = before && (await tx.get('taskStates', before.id));
      if (row) await tx.update('taskStates', row.id, { state, until, doneAt });
      else await tx.add('taskStates', { taskKey, state, until, doneAt });
    }
    for (const bedId of uncovered?.bedIds ?? []) {
      await tx.add('amendments', { bedId, date: uncovered?.date ?? '', kind: 'uncovered' });
    }
  });
  return historyId;
}
