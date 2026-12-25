/**
 * The space that somebody marks out for a crop: a rectangle in its bed, which is pulled by a corner,
 * moved, or given a size in figures. All of it is bed-local, in whole centimetres.
 */
import { bounds, contains, largestFreeRect, localBedShape, type Vec } from '@/domain/geometry';
import type { Bed, Rect, Shape } from '@/domain/types';
import type { Proposal, Sowing } from './propose';

/** Smaller than this there is hardly room for a plant. */
export const LEAST_CM = 10;
/** What a finger marks out goes by steps of this many centimetres. */
export const STEP_CM = 5;

export const corners = ['nw', 'ne', 'se', 'sw'] as const;
export type Corner = (typeof corners)[number];

type Ground = Pick<Bed, 'shape'>;

export const cornerOf = ({ x, y, w, h }: Rect, corner: Corner): Vec => ({
  x: corner.endsWith('w') ? x : x + w,
  y: corner.startsWith('n') ? y : y + h,
});

/** A curve or a slant is not drawn to the centimetre, so this much over the edge is still in. */
const SPARE_CM = 1;
/** An inner corner of a bed that is less deep than this could slip between two places. */
const EVERY_CM = 2;

/** Whether all of its outline is in the bed, and so all of it, as no bed has a hole. */
function isIn({ x, y, w, h }: Rect, whole: Shape): boolean {
  if (whole.type === 'rect') return true; // it is held to the sides already
  const along = (from: number, length: number) => {
    const [first, last] = [from + SPARE_CM, from + length - SPARE_CM];
    const steps = Math.ceil((last - first) / EVERY_CM);
    return Array.from({ length: steps + 1 }, (_, i) => first + ((last - first) * i) / steps);
  };
  const [xs, ys] = [along(x, w), along(y, h)];
  const [left, right, top, bottom] = [
    x + SPARE_CM,
    x + w - SPARE_CM,
    y + SPARE_CM,
    y + h - SPARE_CM,
  ];
  return (
    xs.every((at) => contains(whole, { x: at, y: top }) && contains(whole, { x: at, y: bottom })) &&
    ys.every((at) => contains(whole, { x: left, y: at }) && contains(whole, { x: right, y: at }))
  );
}

/** Made smaller all round until it is in the bed, or else the largest space that there is. */
function fitted(space: Rect, whole: Shape): Rect {
  let { x, y, w, h } = space;
  while (Math.min(w, h) > LEAST_CM + 2 && !isIn({ type: 'rect', x, y, w, h }, whole)) {
    [x, y, w, h] = [x + 1, y + 1, w - 2, h - 2];
  }
  const small: Rect = { type: 'rect', x, y, w, h };
  if (isIn(small, whole)) return small;
  // Its middle is outside, as with sowings in both arms of an L.
  const largest = largestFreeRect(whole, []);
  return largest ? inWhole(largest) : small;
}

const clamp = (value: number, from: number, to: number) => Math.min(Math.max(value, from), to);
const step = (cm: number) => Math.round(cm / STEP_CM) * STEP_CM;

/** The place that the crop has now, as a rectangle to begin with. */
export function spaceOf(
  { sowings, room }: Pick<Proposal, 'room'> & { sowings: readonly Pick<Sowing, 'region'>[] },
  bed: Ground,
): Rect {
  const whole = localBedShape(bed.shape);
  const regions = sowings.flatMap(({ region }) => (region ? [bounds(region)] : []));
  if (regions.length > 0) {
    const [x, y] = [Math.min(...regions.map((r) => r.x)), Math.min(...regions.map((r) => r.y))];
    const w = Math.max(...regions.map((r) => r.x + r.w)) - x;
    const h = Math.max(...regions.map((r) => r.y + r.h)) - y;
    return fitted(inWhole({ type: 'rect', x, y, w, h }), whole);
  }
  const largest = whole.type === 'rect' ? { ...bounds(whole) } : largestFreeRect(whole, []);
  const { x, y, w, h } = room ?? largest ?? bounds(whole);
  return fitted(inWhole({ type: 'rect', x, y, w, h }), whole);
}

const inWhole = ({ type, x, y, w, h }: Rect): Rect => {
  const [left, top] = [Math.ceil(x), Math.ceil(y)];
  return { type, x: left, y: top, w: Math.floor(x + w) - left, h: Math.floor(y + h) - top };
};

/**
 * With a corner pulled to a place, as far as the bed goes. The opposite corner stays. Null where it
 * would reach out of a bed with an odd shape.
 */
export function pulled(space: Rect, corner: Corner, to: Vec, bed: Ground): Rect | null {
  const whole = localBedShape(bed.shape);
  const box = bounds(whole);
  const [left, right] = side(space.x, space.w, corner.endsWith('w'), to.x, [box.x, box.x + box.w]);
  const [top, bottom] = side(space.y, space.h, corner.startsWith('n'), to.y, [
    box.y,
    box.y + box.h,
  ]);
  const next: Rect = { type: 'rect', x: left, y: top, w: right - left, h: bottom - top };
  return isIn(next, whole) ? next : null;
}

/** Where the two ends of a side are when one of them is pulled. It catches on the edge of the bed. */
function side(
  from: number,
  length: number,
  isFirst: boolean,
  to: number,
  [least, most]: [number, number],
): [number, number] {
  const until = from + length;
  const at = to > most - STEP_CM / 2 ? most : to < least + STEP_CM / 2 ? least : step(to);
  return isFirst
    ? [Math.max(least, Math.min(at, until - LEAST_CM)), until]
    : [from, Math.min(most, Math.max(at, from + LEAST_CM))];
}

/** Moved, as far as the bed goes. Null where it would reach out of a bed with an odd shape. */
export function moved(space: Rect, by: Vec, bed: Ground): Rect | null {
  const whole = localBedShape(bed.shape);
  const box = bounds(whole);
  const next = {
    ...space,
    x: clamp(step(space.x + by.x), box.x, box.x + box.w - space.w),
    y: clamp(step(space.y + by.y), box.y, box.y + box.h - space.h),
  };
  return isIn(next, whole) ? next : null;
}

export type Figure = 'x' | 'y' | 'w' | 'h';

/** The least and the most that each figure can be while the others stay. */
export function limitsOf(space: Rect, bed: Ground): Record<Figure, [number, number]> {
  const box = bounds(localBedShape(bed.shape));
  return {
    x: [0, Math.floor(box.w - space.w)],
    y: [0, Math.floor(box.h - space.h)],
    w: [LEAST_CM, Math.floor(box.w - space.x)],
    h: [LEAST_CM, Math.floor(box.h - space.y)],
  };
}

/** With one figure changed, or as it was when that would reach out of a bed with an odd shape. */
export function withFigure(space: Rect, figure: Figure, cm: number, bed: Ground): Rect {
  const [least, most] = limitsOf(space, bed)[figure];
  const next = { ...space, [figure]: clamp(Math.round(cm), least, Math.max(least, most)) };
  return isIn(next, localBedShape(bed.shape)) ? next : space;
}

/** What a finger takes hold of: a corner near it, or else the space itself. Bed-local. */
export function gripAt(space: Rect, at: Vec, reachCm: number): Corner | 'move' | null {
  const near = corners
    .map((corner) => {
      const { x, y } = cornerOf(space, corner);
      return { corner, off: Math.hypot(x - at.x, y - at.y) };
    })
    .sort((a, b) => a.off - b.off)[0];
  if (near && near.off <= reachCm) return near.corner;
  const isInside =
    at.x >= space.x && at.x <= space.x + space.w && at.y >= space.y && at.y <= space.y + space.h;
  return isInside ? 'move' : null;
}
