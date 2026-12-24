/** Adds the chosen records as one step, which can be taken back as one. */

import type { AllotmentDb } from '@/db';
import { db, type Repo, repo, type Tx } from '@/db';
import type { RecordsFile } from './model/file';
import { type Change, type PlotRecords, planRecords } from './model/plan';

/** Of its own, so that taking records back does not touch what was done in the app since. */
export const SCOPE = 'records';

async function apply(tx: Tx, change: Change): Promise<void> {
  if (change.op === 'remove') await tx.remove(change.table, change.id);
  else if (change.op === 'fill') await tx.update('plantings', change.id, change.patch);
  // The table and its row belong together, which is lost on the way through the union.
  else await tx.add(change.table, change.data as never);
}

/** The plot as it is stored now. */
async function readPlot(
  from: AllotmentDb,
  crops: PlotRecords['crops'],
): Promise<PlotRecords | null> {
  const live = async <T extends { deletedAt: number | null }>(rows: Promise<T[]>) =>
    (await rows).filter((row) => row.deletedAt === null);
  const [plot] = await live(from.plots.orderBy('id').toArray());
  if (!plot) return null;
  return {
    plot,
    beds: await live(from.beds.orderBy('id').toArray()),
    plantings: await live(from.plantings.orderBy('id').toArray()),
    amendments: await live(from.amendments.orderBy('id').toArray()),
    areas: await live(from.areas.orderBy('id').toArray()),
    structures: await live(from.structures.orderBy('id').toArray()),
    crops,
  };
}

/**
 * Compares the file with the plot once more, in the same step as the saving, so that what changed
 * since the list was drawn, or a second press of the button, cannot lead to doubles.
 */
export async function addRecords(
  file: RecordsFile,
  keys: ReadonlySet<string>,
  crops: PlotRecords['crops'],
  store: { db: AllotmentDb; repo: Repo } = { db, repo },
): Promise<{ historyId: number | null; count: number }> {
  const { result, historyId } = await store.repo.transaction(
    file.title,
    async (tx) => {
      const records = await readPlot(store.db, crops);
      const items = records ? planRecords(file, records) : [];
      const chosen = items.flatMap((item) =>
        item.state === 'change' && keys.has(item.key) ? [item.change] : [],
      );
      for (const change of chosen) await apply(tx, change);
      return chosen.length;
    },
    { scope: SCOPE },
  );
  return { historyId, count: result };
}

export type TakenBack = 'done' | 'in-use' | 'changed';

/**
 * Takes back the file that was added last, unless something has been written down since about a crop
 * that came with it: that would be left without its crop.
 */
export async function takeBackRecords(
  store: { db: AllotmentDb; repo: Repo } = { db, repo },
): Promise<TakenBack> {
  const step = await store.db.editHistory
    .where('scope')
    .equals(SCOPE)
    .filter((e) => e.undoneSeq === null)
    .last();
  if (!step) return 'changed';
  const added = new Set(
    step.before.filter((r) => r.table === 'plantings' && r.row === null).map((r) => r.id),
  );
  const isAbout = (row: { deletedAt: number | null; plantingId?: string | undefined }) =>
    row.deletedAt === null && row.plantingId !== undefined && added.has(row.plantingId);
  const { harvests, observations, problemLogs, notes, plantings } = store.db;
  const uses = [
    await harvests.filter(isAbout).count(),
    await observations.filter(isAbout).count(),
    await problemLogs.filter(isAbout).count(),
    await notes.filter(isAbout).count(),
    await plantings
      .filter((p) => p.deletedAt === null && added.has(p.hostId ?? '') && !added.has(p.id))
      .count(),
  ];
  if (uses.some((n) => n > 0)) return 'in-use';
  return (await store.repo.undo({ historyId: step.id })).ok ? 'done' : 'changed';
}
