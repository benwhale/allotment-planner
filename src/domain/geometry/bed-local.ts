/**
 * Bed-local coordinates. A planting's region is stored relative to the top-left of its bed's
 * bounding box before rotation, so moving or turning the bed carries its plantings.
 */
import type { Shape } from '../types';
import { type Bounds, bounds, centroid, outline, rotatePoint, translate, type Vec } from './shapes';

/** The bed's bounding box before its rotation is applied. */
export function unrotatedBounds(bed: Shape): Bounds {
  return bed.type === 'rect' ? { x: bed.x, y: bed.y, w: bed.w, h: bed.h } : bounds(bed);
}

function rotationOf(bed: Shape): number {
  return bed.type === 'rect' ? (bed.rotationDeg ?? 0) : 0;
}

export function toBedLocal(bed: Shape, p: Vec): Vec {
  const origin = unrotatedBounds(bed);
  const q = rotatePoint(p, centroid(bed), -rotationOf(bed));
  return { x: q.x - origin.x, y: q.y - origin.y };
}

export function toWorld(bed: Shape, p: Vec): Vec {
  const origin = unrotatedBounds(bed);
  return rotatePoint({ x: p.x + origin.x, y: p.y + origin.y }, centroid(bed), rotationOf(bed));
}

/** The bed's own outline in its local coordinates. */
export function localBedShape(bed: Shape): Shape {
  const origin = unrotatedBounds(bed);
  const upright: Shape =
    bed.type === 'rect' ? { type: 'rect', x: bed.x, y: bed.y, w: bed.w, h: bed.h } : bed;
  return translate(upright, -origin.x, -origin.y);
}

/** A bed-local region as a shape on the plot. */
export function regionToWorld(bed: Shape, region: Shape): Shape {
  const deg = rotationOf(bed);
  const origin = unrotatedBounds(bed);
  if (deg === 0) return translate(region, origin.x, origin.y);
  if (region.type === 'circle') {
    const c = toWorld(bed, { x: region.cx, y: region.cy });
    return { ...region, cx: Math.round(c.x), cy: Math.round(c.y) };
  }
  if (region.type === 'rect') {
    const c = toWorld(bed, { x: region.x + region.w / 2, y: region.y + region.h / 2 });
    return {
      ...region,
      x: Math.round(c.x - region.w / 2),
      y: Math.round(c.y - region.h / 2),
      rotationDeg: ((region.rotationDeg ?? 0) + deg) % 360,
    };
  }
  return {
    ...region,
    points: region.points.map(([x, y]) => {
      const p = toWorld(bed, { x, y });
      return [Math.round(p.x), Math.round(p.y)];
    }),
  };
}

/**
 * Trims a bed-local region to a bed of this size. Returns the same object when it already fits,
 * and null when nothing of it is left. A turned rectangle or a circle that sticks out becomes a
 * polygon.
 */
export function clipRegion(region: Shape, size: { w: number; h: number }): Shape | null {
  const b = bounds(region);
  const e = 0.5; // rotated corners land a hair outside through rounding
  if (b.x >= -e && b.y >= -e && b.x + b.w <= size.w + e && b.y + b.h <= size.h + e) return region;

  if (region.type === 'rect' && (region.rotationDeg ?? 0) % 360 === 0) {
    const x = Math.max(0, region.x);
    const y = Math.max(0, region.y);
    const w = Math.min(size.w, region.x + region.w) - x;
    const h = Math.min(size.h, region.y + region.h) - y;
    return w > 0 && h > 0 ? { ...region, x, y, w, h } : null;
  }

  // Sutherland–Hodgman against the four sides.
  let points = outline(region);
  const sides: [(p: Vec) => boolean, (a: Vec, b: Vec) => Vec][] = [
    [(p) => p.x >= 0, (a, c) => crossX(a, c, 0)],
    [(p) => p.x <= size.w, (a, c) => crossX(a, c, size.w)],
    [(p) => p.y >= 0, (a, c) => crossY(a, c, 0)],
    [(p) => p.y <= size.h, (a, c) => crossY(a, c, size.h)],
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

function crossX(a: Vec, b: Vec, x: number): Vec {
  return { x, y: a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x) };
}

function crossY(a: Vec, b: Vec, y: number): Vec {
  return { x: a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y), y };
}
