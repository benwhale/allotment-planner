/**
 * The space that somebody marks out for a crop: a rectangle in its bed, which is pulled by a corner,
 * moved, or given a size in figures. All of it is bed-local, in whole centimetres.
 */
import {
  area,
  bounds,
  intersectionArea,
  largestFreeRect,
  localBedShape,
  type Vec,
} from '@/domain/geometry';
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

/** Beds that are not rectangles are sampled, which can miss a sliver. */
const INSIDE = 0.98;

function isIn(space: Rect, whole: Shape): boolean {
  if (whole.type === 'rect') return true; // it is held to the sides already
  return intersectionArea(space, whole) >= area(space) * INSIDE;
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
    const all = inWhole({ type: 'rect', x, y, w, h });
    if (isIn(all, whole)) return all;
  }
  const largest = whole.type === 'rect' ? { ...bounds(whole) } : largestFreeRect(whole, []);
  const { x, y, w, h } = room ?? largest ?? bounds(whole);
  return inWhole({ type: 'rect', x, y, w, h });
}

const inWhole = ({ type, x, y, w, h }: Rect): Rect => {
  const [left, top] = [Math.ceil(x), Math.ceil(y)];
  return { type, x: left, y: top, w: Math.floor(x + w) - left, h: Math.floor(y + h) - top };
};

/** With a corner pulled to a place, as far as the bed goes. The opposite corner stays. */
export function pulled(space: Rect, corner: Corner, to: Vec, bed: Ground): Rect {
  const whole = localBedShape(bed.shape);
  const box = bounds(whole);
  const [left, right] = side(space.x, space.w, corner.endsWith('w'), to.x, [box.x, box.x + box.w]);
  const [top, bottom] = side(space.y, space.h, corner.startsWith('n'), to.y, [
    box.y,
    box.y + box.h,
  ]);
  const next: Rect = { type: 'rect', x: left, y: top, w: right - left, h: bottom - top };
  return isIn(next, whole) ? next : space;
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

/** Moved, as far as the bed goes. */
export function moved(space: Rect, by: Vec, bed: Ground): Rect {
  const whole = localBedShape(bed.shape);
  const box = bounds(whole);
  const next = {
    ...space,
    x: clamp(step(space.x + by.x), box.x, box.x + box.w - space.w),
    y: clamp(step(space.y + by.y), box.y, box.y + box.h - space.h),
  };
  return isIn(next, whole) ? next : space;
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
