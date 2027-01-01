import { type NewRecord, type Repo, repo } from '@/db';

/** Writes the same line in the ledger of each bed, as one step to undo. Returns the id of that. */
export async function logForBeds(
  label: string,
  bedIds: readonly string[],
  entry: Omit<NewRecord<'amendments'>, 'bedId'>,
  on: { repo: Repo } = { repo },
): Promise<number | null> {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    for (const bedId of bedIds) await tx.add('amendments', { ...entry, bedId });
  });
  return historyId;
}
