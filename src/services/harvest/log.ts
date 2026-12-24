/** Writes down what was picked. */
import { type Repo, repo, type TransactionResult } from '@/db';
import { logStage } from '@/domain/schedule';
import type { Crop, Harvest, ISODate } from '@/domain/types';

export interface Picking {
  /** One planting or one tree. */
  from: { plantingId: string; bedId?: string | undefined } | { treeId: string };
  crop: Crop;
  date: ISODate;
  quantity: Harvest['quantity'];
  /** That was the last of it, or for a crop that stays, the last of this season. */
  isLast?: boolean;
}

/** One step to undo. The last of a crop that is lifted leaves its ground free as well. */
export function logHarvest(
  { from, crop, date, quantity, isLast }: Picking,
  on: { repo: Repo } = { repo },
): Promise<TransactionResult<Harvest>> {
  return on.repo.transaction('Harvest', async (tx) => {
    const harvest = await tx.add('harvests', {
      ...from,
      date,
      quantity,
      ...(isLast && { final: true }),
    });
    const planting = 'plantingId' in from && (await tx.get('plantings', from.plantingId));
    if (isLast && planting) {
      await tx.update('plantings', planting.id, logStage(planting, 'lastHarvest', date, crop));
    }
    return harvest;
  });
}
