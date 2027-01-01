/** The compost that a no-dig bed gets on top each year. */
import { isNoDig } from '../beds';
import { monthOf, yearOf } from '../dates';
import { areaM2 } from '../geometry';
import { plural } from '../reasons';
import type { Amendment, Bed, Crop, ISODate, Planting, Task } from '../types';
import { ledgerFor } from './ledger';
import { isFedByPlant } from './rules';

/** The least that it gets, in cm. */
export const TOP_UP_CM = 2.5;

/** Litres for an area in square metres, on which a centimetre is 10 litres. */
export const topUpLitres = (areaM2: number): number => areaM2 * TOP_UP_CM * 10;

/**
 * Whether a bed still has to get its compost for the season after an autumn. What went on from June
 * counts, because that is when a bed that was full all winter gets it. Crops that stay have
 * mulching among their own jobs.
 */
export const needsTopUp = (
  bed: Pick<Bed, 'id' | 'use' | 'noDig'>,
  amendments: readonly Amendment[],
  autumn: number,
  today: ISODate,
): boolean =>
  isNoDig(bed) &&
  bed.use !== 'perennial' &&
  !ledgerFor(bed.id, amendments, today).some(
    ({ date, kind, mulch }) =>
      date >= `${autumn}-06-01` && (kind === 'compost' || kind === 'manure' || mulch === 'compost'),
  );

// ── How much to buy ──────────────────────────────────────────────────────────

/** Compost and manure are mostly sold in bags of this many litres. */
const BAG_LITRES = 50;
/** A bucketful for each plant. */
const BUCKET_LITRES = 10;

/** To two figures, as an estimate deserves: 87, 340, 1,200. */
export function roughly(amount: number): number {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, amount))) - 1);
  return Math.round(amount / step) * step;
}

/** 'about 810 litres, or 17 bags of 50' */
export function litresInBags(litres: number): string {
  const about = roughly(litres);
  const bags = Math.ceil(about / BAG_LITRES);
  return `about ${plural(about, 'litre')}, or ${plural(bags, 'bag')} of ${BAG_LITRES}`;
}

/** Which of the two a job spreads, if it spreads either. */
export function spreads({ action }: Pick<Task, 'action'>): 'compost' | 'manure' | null {
  const amendment = action && 'amendment' in action ? action.amendment : null;
  return amendment === 'compost' || amendment === 'manure' ? amendment : null;
}

export interface SpreadOn {
  beds: readonly Bed[];
  plantings: readonly Planting[];
  amendments: readonly Amendment[];
  crops: (cropId: string) => Crop | undefined;
}

/**
 * The litres that a job of spreading compost or manure takes at least. A no-dig bed gets its yearly
 * layer all over. Otherwise it goes where the crop is to stand, and big plants get a bucketful each.
 * Null when it is not such a job, or nobody can tell.
 */
export function litresFor(
  task: Pick<Task, 'action' | 'bedId' | 'plantingId' | 'window'>,
  { beds, plantings, amendments, crops }: SpreadOn,
  today: ISODate,
): number | null {
  const bed = beds.find(({ id }) => id === task.bedId);
  if (!bed || !spreads(task)) return null;
  const { from } = task.window;
  const autumn = yearOf(from) - (monthOf(from) >= 8 ? 0 : 1);
  const planting = plantings.find(({ id }) => id === task.plantingId);
  if (!planting || needsTopUp(bed, amendments, autumn, today))
    return topUpLitres(areaM2(bed.shape));
  const crop = crops(planting.cropId);
  if (crop && isFedByPlant(crop)) {
    return planting.plantCount ? planting.plantCount * BUCKET_LITRES : null;
  }
  return topUpLitres(areaM2(planting.region ?? bed.shape));
}

/** 'That is about 810 litres, or 17 bags of 50, for all of them.' Empty when nobody can tell for all of them. */
export function compostWords(
  tasks: readonly Parameters<typeof litresFor>[0][],
  on: SpreadOn,
  today: ISODate,
): string {
  const litres = tasks.map((task) => litresFor(task, on, today));
  const known = litres.filter((one) => one !== null);
  if (known.length === 0 || known.length < litres.length) return '';
  return `That is ${litresInBags(known.reduce((sum, one) => sum + one, 0))}${known.length > 1 ? ', for all of them' : ''}.`;
}
