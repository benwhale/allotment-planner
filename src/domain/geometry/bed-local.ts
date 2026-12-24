/**
 * Bed-local coordinates. A planting's region is stored relative to the top-left of its bed's
 * bounding box before rotation, so moving or turning the bed carries its plantings.
 */
import type { Shape } from '../types';
import { largestRectWhere } from './free-space';
import {
  bounds,
  contains,
  normaliseDeg,
  outline,
  overlapFraction,
  pivot,
  rotatePoint,
  rotationOf,
  translate,
  unrotatedBounds,
  type Vec,
} from './shapes';

export function toBedLocal(bed: Shape, p: Vec): Vec {
  const origin = unrotatedBounds(bed);
  const q = rotatePoint(p, pivot(bed), -rotationOf(bed));
  return { x: q.x - origin.x, y: q.y - origin.y };
}

export function toWorld(bed: Shape, p: Vec): Vec {
  const origin = unrotatedBounds(bed);
  return rotatePoint({ x: p.x + origin.x, y: p.y + origin.y }, pivot(bed), rotationOf(bed));
}

/** The bed's own outline in its local coordinates. */
export function localBedShape(bed: Shape): Shape {
  const origin = unrotatedBounds(bed);
  const local = translate(bed, -origin.x, -origin.y);
  if (local.type === 'circle') return local;
  const { rotationDeg: _, ...upright } = local;
  return upright;
}

/** A bed-local region as a shape on the plot. */
export function regionToWorld(bed: Shape, region: Shape): Shape {
  const from = pivot(region);
  const to = toWorld(bed, from);
  const moved = translate(region, to.x - from.x, to.y - from.y);
  const deg = rotationOf(bed);
  if (moved.type === 'circle' || deg === 0) return moved;
  return { ...moved, rotationDeg: normaliseDeg(rotationOf(region) + deg) };
}

/**
 * How far crops have to move in their bed's own coordinates to stay where they stand on the plot
 * when the bed gets a new outline. That is not zero when the bed grew or shrank on its left or top
 * side, because the corner it is measured from then moved.
 *
 * A bed that also turned, or that went further than its change of size explains, takes its crops
 * along: zero.
 */
export function cornerShift(before: Shape, after: Shape): Vec {
  const [was, is] = [unrotatedBounds(before), unrotatedBounds(after)];
  const corner = toBedLocal(after, toWorld(before, { x: 0, y: 0 }));
  const isExplained = (shift: number, growth: number) =>
    shift >= Math.min(0, growth) - 1 && shift <= Math.max(0, growth) + 1;
  if (
    rotationOf(before) !== rotationOf(after) ||
    !isExplained(corner.x, is.w - was.w) ||
    !isExplained(corner.y, is.h - was.h)
  ) {
    return { x: 0, y: 0 };
  }
  return { x: Math.round(corner.x), y: Math.round(corner.y) };
}

/**
 * Trims a bed-local region to its bed, given in local coordinates too. Returns the same object when
 * it already fits, and null when nothing useful is left. In a rectangular bed the cut is exact. In
 * any other bed the result is the largest rectangle of the region that is still on the bed.
 */
export function clipRegion(region: Shape, localBed: Shape): Shape | null {
  if (localBed.type !== 'rect') {
    if (overlapFraction(region, localBed, FIT_CELLS) > 0.995) return region;
    const box = bounds(region);
    // A single row can be narrow, so what counts as useful depends on the region's own width.
    const minCm = Math.max(1, Math.min(15, box.w / 2, box.h / 2));
    return largestRectWhere(box, (p) => contains(region, p) && contains(localBed, p), {
      cellCm: Math.max(1, Math.min(5, Math.floor(Math.min(box.w, box.h) / 4))),
      minCm,
    });
  }

  const [left, top] = [localBed.x, localBed.y];
  const [right, bottom] = [left + localBed.w, top + localBed.h];
  const b = bounds(region);
  const e = 0.5; // rotated corners land a hair outside through rounding
  if (b.x >= left - e && b.y >= top - e && b.x + b.w <= right + e && b.y + b.h <= bottom + e) {
    return region;
  }

  if (region.type === 'rect' && rotationOf(region) % 360 === 0) {
    const x = Math.max(left, region.x);
    const y = Math.max(top, region.y);
    const w = Math.min(right, region.x + region.w) - x;
    const h = Math.min(bottom, region.y + region.h) - y;
    return w > 0 && h > 0 ? { ...region, x, y, w, h } : null;
  }

  // Sutherland–Hodgman against the four sides.
  let points = outline(region);
  const sides: [(p: Vec) => boolean, (a: Vec, b: Vec) => Vec][] = [
    [(p) => p.x >= left, (a, c) => crossX(a, c, left)],
    [(p) => p.x <= right, (a, c) => crossX(a, c, right)],
    [(p) => p.y >= top, (a, c) => crossY(a, c, top)],
    [(p) => p.y <= bottom, (a, c) => crossY(a, c, bottom)],
  ];
  for (const [inside, cross] of sides) {
    const next: Vec[] = [];
    for (const [i, a] of points.entries()) {
      const c = points[(i + 1) % points.length] as Vec;
      if (inside(a)) next.push(a);
      if (inside(a) !== inside(c)) next.push(cross(a, c));
    }
    points = next;
  }
  const whole = points
    .map((p): [number, number] => [Math.round(p.x), Math.round(p.y)])
    .filter((p, i, all) => {
      const previous = all[(i + all.length - 1) % all.length];
      return all.length === 1 || p[0] !== previous?.[0] || p[1] !== previous[1];
    });
  if (whole.length < 3) return null;
  return { type: 'polygon', points: whole };
}

const FIT_CELLS = 40;

/**
 * What becomes of a region when its bed changes from one shape to another, all three in the same
 * coordinates: the same object when the bed still holds as much of it as before, otherwise the
 * region trimmed to the new bed.
 */
export function refitRegion(region: Shape, before: Shape, after: Shape): Shape | null {
  // Exact for the usual case: an upright box in a rectangular bed that got shorter by a little.
  if (before.type === 'rect' && after.type === 'rect' && clipRegion(region, before) === region) {
    return clipRegion(region, after);
  }
  const held = overlapFraction(region, before, FIT_CELLS);
  if (overlapFraction(region, after, FIT_CELLS) >= held - 0.002) return region;
  return clipRegion(region, after);
}

function crossX(a: Vec, b: Vec, x: number): Vec {
  return { x, y: a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x) };
}

function crossY(a: Vec, b: Vec, y: number): Vec {
  return { x: a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y), y };
}
