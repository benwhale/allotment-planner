/** Which plantings grow among each other, such as beans up the sweetcorn. */
import { area, intersectionArea } from '../geometry';
import type { Planting, Shape } from '../types';

type Placed = Pick<Planting, 'id' | 'bedId'> & {
  hostId?: string | undefined;
  region?: Shape | undefined;
};

/** One of them names the other, or both name the same one. */
const isLinked = (a: Placed, b: Placed): boolean =>
  a.hostId === b.id || b.hostId === a.id || (a.hostId !== undefined && a.hostId === b.hostId);

/**
 * Whether two plantings grow among each other: they are linked through `hostId`, and at least half
 * of the ground of the smaller one is shared. The link alone does not tell. Taking back an older
 * step, or merging a backup from another device, can move one without the other, and from then on
 * each stands on ground of its own.
 */
export const growTogether = (a: Placed, b: Placed): boolean =>
  a.id !== b.id && a.bedId === b.bedId && isLinked(a, b) && haveOneGround(a, b);

/** Whether at least half of the smaller of two pieces of a bed is in the other one as well. */
export function haveOneGround(a: Pick<Placed, 'region'>, b: Pick<Placed, 'region'>): boolean {
  if (!a.region || !b.region) return true;
  const smaller = Math.min(area(a.region), area(b.region));
  return intersectionArea(a.region, b.region) >= smaller / 2;
}
