/** How a crop is counted and written down when it is picked. */
import { addDays } from '../dates';
import { cropNoun, isLifted, isPerennial } from '../schedule';
import { later } from '../schedule/anchors';
import { canLiftAll } from '../schedule/crop';
import type { Crop, Harvest, ISODate, Task } from '../types';

/** Plants that stand this far apart give pieces that are big enough to count. */
const BIG_PLANT_CM = 15;
const ONE_A_PLANT = new Set<Crop['glyph']>(['root', 'allium', 'leek', 'beet', 'brassica', 'salad']);

/**
 * What it is counted in, for a crop that people count: 'leeks', 'pumpkins', or 'plants' where the
 * name of the crop has no plural. Undefined for one that comes by the handful, the bowl or the trug.
 */
export function countedAs(crop: Crop): string | undefined {
  const { glyph, harvest, spacing, methods } = crop;
  if (glyph === 'sweetcorn') return 'cobs';
  const isWholeSquash = glyph === 'cucurbit' && harvest.style !== 'pick-over';
  const isHead =
    ONE_A_PLANT.has(glyph) &&
    canLiftAll(crop) &&
    harvest.style !== 'store' &&
    spacing.inRowCm >= BIG_PLANT_CM &&
    !methods.some((method) => method.id === 'tubers');
  if (!isHead && !isWholeSquash) return undefined;
  const noun = cropNoun(crop);
  return noun.endsWith('s') && !noun.includes(' and ') ? noun : 'plants';
}

/** What to start from when a harvest is written down: the same as last time, or a fair guess. */
export function usualAmount(
  crop: Crop,
  earlier: readonly Pick<Harvest, 'date' | 'quantity'>[],
): Harvest['quantity'] {
  const [latest] = [...earlier].sort((a, b) => b.date.localeCompare(a.date));
  if (latest) return latest.quantity;
  return countedAs(crop) ? { kind: 'count', n: 1 } : { kind: 'rough', size: 'bowl' };
}

/** What it means for a crop that the last of it was picked. */
export function lastPickWords(crop: Crop, isTree: boolean): string {
  if (isTree || isPerennial(crop)) return 'There is no more until next year.';
  return isLifted(crop) ? 'The ground then counts as free.' : 'Clearing the bed comes next.';
}

/** Nobody has to look at a crop again before this many days have passed. */
const LOOK_AGAIN_DAYS = 4;

/** The day to ask again about a crop that was not ready. One still to come is not due before that. */
export const lookAgainOn = ({ window: { from } }: Pick<Task, 'window'>, today: ISODate): ISODate =>
  addDays(later(today, from), LOOK_AGAIN_DAYS);
