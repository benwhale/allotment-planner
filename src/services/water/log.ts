/** Writes down that beds were watered. */
import { type Repo, repo, type TransactionResult } from '@/db';
import type { Bed, ISODate, Plot, WateringEvent } from '@/domain/types';
import { resolveWatering, type SoakSize, usualSoak, type WateringChoice } from '@/domain/water';
import { readBedWater } from './hooks';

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

/**
 * Says again how much a watering was, or each one of a round, as a single step to undo. A soak or a
 * light watering is measured by what each bed asked for just before it, on the day it was for.
 */
export async function changeWatering(
  round: readonly { event: WateringEvent; bed: Bed }[],
  choice: WateringChoice,
  defaults: Plot['defaults'],
): Promise<TransactionResult<WateringEvent[]>> {
  const isMeasured = choice.kind === 'soak' || choice.kind === 'light';
  const poured = await Promise.all(
    round.map(async ({ event: { id, date }, bed }) => {
      const before = isMeasured ? await readBedWater(bed.id, { on: date, without: id }) : undefined;
      return { id, amount: resolveWatering(choice, before ?? usualSoak(bed, defaults), defaults) };
    }),
  );
  return repo.transaction('Watering', async (tx) => {
    const events: WateringEvent[] = [];
    for (const { id, amount } of poured) events.push(await tx.update('wateringEvents', id, amount));
    return events;
  });
}
