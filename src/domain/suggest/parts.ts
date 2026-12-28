/** A bed cut into twelve equal parts across its longer side, which is how the draft shares it out. */
import { largestFreeRect, localBedShape, overlapFraction } from '../geometry';
import type { Bed, GrowItem, Rect, Shape } from '../types';

/** Halves, thirds and quarters all come out even. */
export const PARTS = 12;

export type Place = NonNullable<GrowItem['place']>;
/** Some that lie next to each other: from 0 to 6 is the first half of the bed. */
export interface Part {
  from: number;
  to: number;
}

export const isWhole = ({ from, to }: Part): boolean => to - from === PARTS;

/** The ground that the parts are cut from: all of a rectangle, or the largest one that fits in. */
export function groundOf({ shape }: Pick<Bed, 'shape'>): Rect | null {
  const local = localBedShape(shape);
  return local.type === 'rect' ? local : largestFreeRect(local, []);
}

export function cut(ground: Rect, { from, to }: Part): Rect {
  const isLong = ground.w >= ground.h;
  const length = isLong ? ground.w : ground.h;
  const [start, end] = [from, to].map((n) => Math.round((length * n) / PARTS)) as [number, number];
  return isLong
    ? { ...ground, x: ground.x + start, w: end - start }
    : { ...ground, y: ground.y + start, h: end - start };
}

/** The same as the region of a planting. Undefined for all of the bed, whatever its shape. */
export function regionOf(bed: Pick<Bed, 'shape'>, part: Part): Rect | undefined {
  const ground = isWhole(part) ? null : groundOf(bed);
  return ground ? cut(ground, part) : undefined;
}

/** Less of a part than this does not count: nobody minds a corner. */
const CORNER = 0.1;

/**
 * Which of the parts something stands in, as a bit for each. One more is for what a bed that is no
 * rectangle has beside them: only a crop that gets all of the bed goes there.
 */
export function maskOf(ground: Rect, region: Shape | undefined): number {
  if (!region) return ALL;
  let mask = 1 - overlapFraction(region, ground) > CORNER ? BESIDE : 0;
  for (let n = 0; n < PARTS; n++) {
    if (overlapFraction(cut(ground, { from: n, to: n + 1 }), region) > CORNER) mask |= 1 << n;
  }
  return mask;
}

const BESIDE = 1 << PARTS;
const ALL = 2 * BESIDE - 1;
/** The twelve parts, without what is beside them. */
export const INSIDE = BESIDE - 1;

/** The part that has just these bits. Null where they do not lie next to each other. */
export function partOf(mask: number): Part | null {
  const inside = mask & INSIDE;
  const from = [...Array(PARTS).keys()].find((n) => inside & (1 << n));
  if (from === undefined) return null;
  const to = 32 - Math.clz32(inside);
  return (maskFor({ from, to }) & INSIDE) === inside ? { from, to } : null;
}

export const maskFor = (part: Part): number =>
  isWhole(part) ? ALL : ((1 << (part.to - part.from)) - 1) << part.from;
