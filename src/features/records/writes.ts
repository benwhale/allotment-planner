/** Adds the chosen records as one step, which can be taken back as one. */
import { repo, type Tx } from '@/db';
import type { Change } from './model/plan';

/** Of its own, so that taking records back does not touch what was done in the app since. */
export const SCOPE = 'records';

export async function apply(tx: Tx, changes: readonly Change[]): Promise<void> {
  for (const change of changes) {
    if (change.op === 'remove') await tx.remove(change.table, change.id);
    else if (change.op === 'fill') await tx.update('plantings', change.id, change.patch);
    // The table and its row belong together, which is lost on the way through the union.
    else await tx.add(change.table, change.data as never);
  }
}

export async function addRecords(changes: readonly Change[], label: string) {
  const { historyId } = await repo.transaction(label, (tx) => apply(tx, changes), {
    scope: SCOPE,
  });
  return historyId;
}
