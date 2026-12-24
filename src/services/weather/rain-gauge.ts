/** Saves what the user read from their rain gauge. It beats the weather service's rain that day. */
import { type AllotmentDb, db, type Repo, repo, type TransactionResult } from '@/db';
import type { ISODate, RainReading } from '@/domain/types';

/**
 * Writes one reading per day as a single undo step. They take the place of any for the same days,
 * and of the rows in `instead`: those of a reading that this one puts right. Spread a total over
 * several days first with `water.spreadGaugeTotal`.
 */
export function saveRainReadings(
  plotId: string,
  readings: readonly { date: ISODate; mm: number }[],
  {
    instead = [],
    on = { db, repo },
  }: { instead?: readonly RainReading[]; on?: { db: AllotmentDb; repo: Repo } } = {},
): Promise<TransactionResult<void>> {
  return on.repo.transaction('Rain gauge', async (tx) => {
    const isReplaced = ({ id, date }: RainReading) =>
      readings.some((r) => r.date === date) || instead.some((r) => r.id === id);
    for (const row of await on.db.rainReadings.where({ plotId }).toArray()) {
      if (row.deletedAt === null && isReplaced(row)) await tx.remove('rainReadings', row.id);
    }
    // New rows, so that all of a reading's rows tell when it was made.
    for (const { date, mm } of readings) await tx.add('rainReadings', { plotId, date, mm });
  });
}
