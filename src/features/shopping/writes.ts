/** What the shopping list saves. Each call is one step that can be undone. */
import { type Repo, repo } from '@/db';
import type { ISODate, TaskState } from '@/domain/types';

/** Ticks something off, or puts it back on the list. */
export async function saveBought(
  label: string,
  keys: readonly string[],
  isBought: boolean,
  today: ISODate,
  taskStates: readonly TaskState[],
  on: { repo: Repo } = { repo },
): Promise<number | null> {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    for (const taskKey of keys) {
      const known = taskStates.filter((row) => row.taskKey === taskKey);
      const rows = (await Promise.all(known.map(({ id }) => tx.get('taskStates', id)))).filter(
        (row) => row !== undefined,
      );
      if (!isBought) {
        for (const { id } of rows) await tx.remove('taskStates', id);
      } else if (rows[0]) {
        await tx.update('taskStates', rows[0].id, { state: 'done', doneAt: today });
      } else {
        await tx.add('taskStates', { taskKey, state: 'done', doneAt: today });
      }
    }
  });
  return historyId;
}
