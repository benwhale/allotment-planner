/** Writes down that beds were watered. */
import { type Repo, repo, type TransactionResult } from '@/db';
import type { ISODate, Plot, WateringEvent } from '@/domain/types';
import { resolveWatering, type SoakSize, type WateringChoice } from '@/domain/water';

/** One bed, or a round of several, as a single step to undo. */
export function logWatering(
  beds: readonly SoakSize[],
  choice: WateringChoice,
  {
    date,
    defaults,
    sourceButtId,
    on = { repo },
  }: {
    date: ISODate;
    defaults: Plot['defaults'];
    /** The butt it came from, when the user said. */
    sourceButtId?: string | undefined;
    on?: { repo: Repo };
  },
): Promise<TransactionResult<WateringEvent[]>> {
  return on.repo.transaction('Watering', async (tx) => {
    const events: WateringEvent[] = [];
    for (const bed of beds) {
      const poured = resolveWatering(choice, bed, defaults);
      const from = sourceButtId ? { sourceButtId } : {};
      events.push(await tx.add('wateringEvents', { bedId: bed.bedId, date, ...poured, ...from }));
    }
    return events;
  });
}
