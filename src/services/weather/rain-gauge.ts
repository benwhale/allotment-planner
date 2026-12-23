/** Saves what the user read from their rain gauge. It beats the weather service's rain that day. */
import { type AllotmentDb, db, type Repo, repo, type TransactionResult } from '@/db';
import type { ISODate } from '@/domain/types';

/**
 * Writes one reading per day as a single undo step, and replaces any earlier reading for the same
 * day. Spread a total over several days first with `water.spreadGaugeTotal`.
 */
export function saveRainReadings(
  plotId: string,
  readings: readonly { date: ISODate; mm: number }[],
  { on = { db, repo } }: { on?: { db: AllotmentDb; repo: Repo } } = {},
): Promise<TransactionResult<void>> {
  return on.repo.transaction('Rain gauge', async (tx) => {
    for (const { date, mm } of readings) {
      const sameDay = await on.db.rainReadings.where({ plotId, date }).toArray();
      const [current, ...extra] = sameDay.filter((r) => r.deletedAt === null);
      if (current) await tx.update('rainReadings', current.id, { mm });
      else await tx.add('rainReadings', { plotId, date, mm });
      for (const reading of extra) await tx.remove('rainReadings', reading.id);
    }
  });
}
