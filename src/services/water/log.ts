/** Writes down that beds were watered. */
import { type Repo, repo, type TransactionResult } from '@/db';
import type { Bed, ISODate, Plot, WateringEvent } from '@/domain/types';
import { resolveWatering, type SoakSize, usualSoak, type WateringChoice } from '@/domain/water';
import { type PlotWater, readPlotWater } from './hooks';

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
    /** The butt it came from. Without one it came from the tap. */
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
 * light watering is measured by what each bed asked for just before it, on the day it was for. That
 * takes longer than counting cans, so it is worked out inside the transaction: of two quick taps,
 * the last one counts.
 */
export function changeWatering(
  round: readonly { event: WateringEvent; bed: Bed }[],
  choice: WateringChoice,
  defaults: Plot['defaults'],
): Promise<TransactionResult<WateringEvent[]>> {
  const isMeasured = choice.kind === 'soak' || choice.kind === 'light';
  const without = round.map(({ event }) => event.id);
  return repo.transaction('Watering', async (tx) => {
    const before = new Map<ISODate, PlotWater['beds']>();
    if (isMeasured) {
      for (const on of new Set(round.map(({ event }) => event.date))) {
        before.set(on, (await readPlotWater({ on, without })).beds);
      }
    }
    const events: WateringEvent[] = [];
    for (const { event, bed } of round) {
      const size = before.get(event.date)?.get(bed.id) ?? usualSoak(bed, defaults);
      const poured = resolveWatering(choice, size, defaults);
      events.push(await tx.update('wateringEvents', event.id, poured));
    }
    return events;
  });
}

/** Says where a watering came from, or each one of a round, as a single step to undo. */
export function changeSource(
  round: readonly WateringEvent[],
  /** Without one it came from the tap. */
  sourceButtId: string | undefined,
): Promise<TransactionResult<WateringEvent[]>> {
  return repo.transaction('Watering', async (tx) => {
    const events: WateringEvent[] = [];
    for (const { id } of round) {
      events.push(await tx.update('wateringEvents', id, { sourceButtId }));
    }
    return events;
  });
}
