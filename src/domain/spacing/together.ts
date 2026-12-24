/** Which plantings grow among each other, such as beans up the sweetcorn. */
import { area, intersectionArea } from '../geometry';
import type { Planting } from '../types';

type Placed = Pick<Planting, 'id' | 'hostId' | 'bedId' | 'region'>;

const hostOf = ({ id, hostId }: Placed) => hostId ?? id;

/**
 * Whether two plantings grow among each other: one names the other in `hostId`, or both name the
 * same one, and they stand on the same ground. Ids alone do not tell. Taking back an older step, or
 * merging a backup from another device, can move one without the other, and from then on each
 * stands on ground of its own.
 */
export function growTogether(a: Placed, b: Placed): boolean {
  if (a.id === b.id || a.bedId !== b.bedId || hostOf(a) !== hostOf(b)) return false;
  if (!a.region || !b.region) return true;
  const smaller = Math.min(area(a.region), area(b.region));
  return intersectionArea(a.region, b.region) >= smaller / 2;
}
