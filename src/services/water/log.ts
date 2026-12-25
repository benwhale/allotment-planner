/** Writes down that beds were watered, and puts right what was written down. */
import { type RecordPatch, type Repo, repo, type TransactionResult, type Tx } from '@/db';
import { DEFAULT_TIME_ZONE } from '@/domain/dates';
import type { Bed, ISODate, Plot, Structure, WateringEvent } from '@/domain/types';
import {
  isButt,
  levelCorrected,
  resolveWatering,
  type SoakSize,
  usualSoak,
  type WateringChoice,
} from '@/domain/water';
import { type PlotWater, readPlotWater } from './hooks';

/** One bed, or a round of several, as a single step to undo. */
export function logWatering(
  /** A bed can have a choice of its own, for when the water only went part of the way. */
  beds: readonly (SoakSize & { choice?: WateringChoice })[],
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
      const poured = resolveWatering(bed.choice ?? choice, bed, defaults);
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
    const corrections = round.map(({ event: { id, date }, bed }) => {
      const size = before.get(date)?.get(bed.id) ?? usualSoak(bed, defaults);
      return { id, patch: resolveWatering(choice, size, defaults) };
    });
    return putRight(tx, corrections);
  });
}

/**
 * Says where a watering came from, or on which day it was, for one or for each one of a round, as a
 * single step to undo. Without a butt it came from the tap.
 */
export const correctWatering = (
  round: readonly WateringEvent[],
  patch: Pick<Patch, 'sourceButtId' | 'date'>,
): Promise<TransactionResult<WateringEvent[]>> =>
  repo.transaction('Watering', (tx) =>
    putRight(
      tx,
      round.map(({ id }) => ({ id, patch })),
    ),
  );

/** Takes a watering away that never was. */
export const removeWatering = (
  { id }: WateringEvent,
  label = 'Watering',
): Promise<TransactionResult<WateringEvent[]>> =>
  repo.transaction(label, (tx) => putRight(tx, [{ id, patch: null }]));

/** The time zone in which something on a plot was written down. */
export const zoneOf = async (tx: Tx, { plotId }: Pick<Structure, 'plotId'>): Promise<string> =>
  (await tx.get('plots', plotId))?.location?.timezone ?? DEFAULT_TIME_ZONE;

type Patch = RecordPatch<'wateringEvents'>;

/**
 * Changes waterings, or takes away those that have no patch. What somebody saw in a butt stays what
 * they saw, whatever had been taken out of it before they looked.
 */
async function putRight(
  tx: Tx,
  corrections: readonly { id: string; patch: Patch | null }[],
): Promise<WateringEvent[]> {
  const was: WateringEvent[] = [];
  const is: WateringEvent[] = [];
  for (const { id, patch } of corrections) {
    const event = await tx.get('wateringEvents', id);
    if (event) was.push(event);
    if (patch) is.push(await tx.update('wateringEvents', id, patch));
    else await tx.remove('wateringEvents', id);
  }
  for (const id of new Set([...was, ...is].flatMap((event) => event.sourceButtId ?? []))) {
    const butt = await tx.get('structures', id);
    if (!butt || !isButt(butt)) continue;
    const levelL = levelCorrected(butt, was, is, await zoneOf(tx, butt));
    if (levelL === butt.butt.levelL) continue;
    await tx.update('structures', id, { butt: { ...butt.butt, levelL } });
  }
  return is;
}
