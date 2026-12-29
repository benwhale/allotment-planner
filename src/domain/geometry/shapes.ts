/** Shapes in integer world centimetres: x to the right, y down, angles clockwise in degrees. */
import type { Shape } from '../types';

export interface Vec {
  x: number;
  y: number;
}

export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

const CIRCLE_SIDES = 48;

export function rotatePoint(p: Vec, about: Vec, deg: number): Vec {
  if (deg % 360 === 0) return { ...p };
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = p.x - about.x;
  const dy = p.y - about.y;
  return { x: about.x + dx * cos - dy * sin, y: about.y + dx * sin + dy * cos };
}

/** The point a shape turns about: the centre of its bounding box before rotation. */
export function pivot(shape: Shape): Vec {
  const b = unrotatedBounds(shape);
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

/** The bounding box before rotation is applied. */
export function unrotatedBounds(shape: Shape): Bounds {
  if (shape.type === 'rect') return { x: shape.x, y: shape.y, w: shape.w, h: shape.h };
  if (shape.type === 'polygon') return boundsOfPoints(shape.points.map(([x, y]) => ({ x, y })));
  return { x: shape.cx - shape.r, y: shape.cy - shape.r, w: shape.r * 2, h: shape.r * 2 };
}

export function rotationOf(shape: Shape): number {
  return shape.type === 'circle' ? 0 : (shape.rotationDeg ?? 0);
}

/** The outline as points. A circle becomes a 48-sided polygon. */
export function outline(shape: Shape): Vec[] {
  switch (shape.type) {
    case 'rect': {
      const { x, y, w, h } = shape;
      return [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ].map((p) => rotatePoint(p, pivot(shape), rotationOf(shape)));
    }
    case 'polygon': {
      const centre = pivot(shape);
      return shape.points.map(([x, y]) => rotatePoint({ x, y }, centre, rotationOf(shape)));
    }
    case 'circle':
      return Array.from({ length: CIRCLE_SIDES }, (_, i) => {
        const a = (i / CIRCLE_SIDES) * Math.PI * 2;
        return { x: shape.cx + shape.r * Math.cos(a), y: shape.cy + shape.r * Math.sin(a) };
      });
  }
}

/** Twice the signed area and the area-weighted centroid sums of a ring. */
function ringSums(points: Vec[]): { doubleArea: number; sx: number; sy: number } {
  let doubleArea = 0;
  let sx = 0;
  let sy = 0;
  for (const [i, p] of points.entries()) {
    const q = points[(i + 1) % points.length] as Vec;
    const cross = p.x * q.y - q.x * p.y;
    doubleArea += cross;
    sx += (p.x + q.x) * cross;
    sy += (p.y + q.y) * cross;
  }
  return { doubleArea, sx, sy };
}

/** Square centimetres. */
export function area(shape: Shape): number {
  if (shape.type === 'rect') return shape.w * shape.h;
  if (shape.type === 'circle') return Math.PI * shape.r ** 2;
  return Math.abs(ringSums(outline(shape)).doubleArea) / 2;
}

export function areaM2(shape: Shape): number {
  return area(shape) / 10_000;
}

/** The smallest upright box around the shape, after rotation. */
export function bounds(shape: Shape): Bounds {
  if (shape.type === 'circle') return unrotatedBounds(shape);
  return boundsOfPoints(outline(shape));
}

export function boundsOfPoints(points: Vec[]): Bounds {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

export function centroid(shape: Shape): Vec {
  if (shape.type === 'rect') return { x: shape.x + shape.w / 2, y: shape.y + shape.h / 2 };
  if (shape.type === 'circle') return { x: shape.cx, y: shape.cy };
  const { doubleArea, sx, sy } = ringSums(outline(shape));
  if (doubleArea === 0) {
    const b = bounds(shape);
    return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  }
  return { x: sx / (3 * doubleArea), y: sy / (3 * doubleArea) };
}

/** Points on the edge count as inside for rectangles and circles. */
export function contains(shape: Shape, p: Vec): boolean {
  if (shape.type === 'circle') return Math.hypot(p.x - shape.cx, p.y - shape.cy) <= shape.r;
  if (shape.type === 'rect') {
    // Free ground is found by asking this thousands of times, mostly of beds that lie straight.
    const q = shape.rotationDeg ? rotatePoint(p, centroid(shape), -shape.rotationDeg) : p;
    const e = 1e-6;
    return (
      q.x >= shape.x - e &&
      q.x <= shape.x + shape.w + e &&
      q.y >= shape.y - e &&
      q.y <= shape.y + shape.h + e
    );
  }
  return isInRing(outline(shape), p);
}

function isInRing(points: Vec[], p: Vec): boolean {
  let inside = false;
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length] as Vec;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

export function distanceToSegment(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t =
    lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Zero inside the shape, otherwise the gap to its nearest edge. */
export function distanceToShape(shape: Shape, p: Vec): number {
  if (shape.type === 'circle') {
    return Math.max(0, Math.hypot(p.x - shape.cx, p.y - shape.cy) - shape.r);
  }
  if (contains(shape, p)) return 0;
  const points = outline(shape);
  return Math.min(
    ...points.map((a, i) => distanceToSegment(p, a, points[(i + 1) % points.length] as Vec)),
  );
}

/** Whether what a shape calls its width runs up and down for someone who sees it turned this far. */
export function isSideways(shape: Shape, turnDeg: number): boolean {
  const { x, y } = rotatePoint({ x: 1, y: 0 }, { x: 0, y: 0 }, rotationOf(shape) + turnDeg);
  return Math.abs(y) > Math.abs(x);
}

/** Rounding to whole centimetres makes this much of two shapes that only touch. */
const SLACK_CM = 2;

/** An outline with every side of it moved inwards. */
function inset(points: Vec[], by: number): Vec[] {
  const turn = Math.sign(ringSums(points).doubleArea);
  /** The way inwards from the side that begins at each point. */
  const inwards = points.map((p, i): Vec => {
    const q = points[(i + 1) % points.length] as Vec;
    const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    return { x: ((p.y - q.y) * turn) / length, y: ((q.x - p.x) * turn) / length };
  });
  return points.map((p, i) => {
    const [a, b] = [inwards.at(i - 1), inwards[i]] as [Vec, Vec];
    // Both sides that meet here move by that much. In a sharp corner they would meet far away.
    const far = by / Math.max(0.2, 1 + a.x * b.x + a.y * b.y);
    return { x: p.x + (a.x + b.x) * far, y: p.y + (a.y + b.y) * far };
  });
}

/** Whether two lines cross, each with its ends on either side of the other. */
function isCrossing([a, b]: [Vec, Vec], [c, d]: [Vec, Vec]): boolean {
  const side = (p: Vec, q: Vec, r: Vec) =>
    Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

const sidesOf = (points: Vec[]): [Vec, Vec][] =>
  points.map((p, i) => [p, points[(i + 1) % points.length] as Vec]);

/** Whether one shape lies on the other. Two that only touch do not. */
export function overlaps(a: Shape, b: Shape): boolean {
  // Only one of them is taken smaller, so that two that are alike in the same place do overlap.
  const [inner, corners] = [inset(outline(a), SLACK_CM), outline(b)];
  return (
    inner.some((p) => contains(b, p)) ||
    corners.some((p) => isInRing(inner, p)) ||
    sidesOf(inner).some((side) => sidesOf(corners).some((other) => isCrossing(side, other)))
  );
}

/** The gap between two shapes where they are closest. Zero if they touch or overlap. */
export function gapBetween(a: Shape, b: Shape): number {
  if (overlaps(a, b)) return 0;
  const from = (shape: Shape, other: Shape) =>
    Math.min(...outline(shape).map((p) => distanceToShape(other, p)));
  return Math.min(from(a, b), from(b, a));
}

/** A shape that a grid as fine as this still misses has no area to speak of. */
const FINEST_GRID = 200;

/** The centres of an even grid of cells that fall inside a shape. */
function centresOn(shape: Shape, cols: number, rows: number): Vec[] {
  const b = bounds(shape);
  const points: Vec[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const p = { x: b.x + ((col + 0.5) / cols) * b.w, y: b.y + ((row + 0.5) / rows) * b.h };
      if (contains(shape, p)) points.push(p);
    }
  }
  return points;
}

/**
 * Points all over a shape, as many each way. An L of narrow borders lies between the centres of a
 * coarse grid, so it gets a finer one, until enough of them are on it.
 */
export function samplePoints(shape: Shape, cells = 24): Vec[] {
  const points = centresOn(shape, cells, cells);
  return points.length < cells && cells < FINEST_GRID ? samplePoints(shape, cells * 2) : points;
}

const [FEWEST, MOST] = [3, 40];

/**
 * Points all over a shape, no more than `cm` apart, so that a long one has more of them. A shape so
 * big that this would take thousands has them further apart.
 */
export function pointsEvery(shape: Shape, cm: number): Vec[] {
  const { w, h } = bounds(shape);
  const cells = (side: number) => Math.min(MOST, Math.max(FEWEST, Math.ceil(side / cm)));
  const [cols, rows] = [cells(w), cells(h)];
  const points = centresOn(shape, cols, rows);
  // A narrow shape may lie between them.
  const enough = Math.max(cols, rows);
  return points.length < enough ? samplePoints(shape, enough * 2) : points;
}

const isUpright = (shape: Shape): shape is Extract<Shape, { type: 'rect' }> =>
  shape.type === 'rect' && normaliseDeg(rotationOf(shape)) === 0;

/**
 * The share of `shape` that lies under `other`, from 0 to 1. Most ground in a bed is an upright
 * rectangle, and of those it is worked out. For all else it goes by sampling.
 */
export function overlapFraction(shape: Shape, other: Shape, cells = 24): number {
  if (isUpright(shape) && isUpright(other) && shape.w > 0 && shape.h > 0) {
    const shared = (at: number, size: number, from: number, length: number) =>
      Math.max(0, Math.min(at + size, from + length) - Math.max(at, from)) / size;
    return shared(shape.x, shape.w, other.x, other.w) * shared(shape.y, shape.h, other.y, other.h);
  }
  const points = samplePoints(shape, cells);
  if (points.length === 0) return 0;
  return points.filter((p) => contains(other, p)).length / points.length;
}

/** Square centimetres shared by two shapes, by sampling the smaller one. */
export function intersectionArea(a: Shape, b: Shape, cells = 48): number {
  const [small, large] = area(a) <= area(b) ? [a, b] : [b, a];
  return overlapFraction(small, large, cells) * area(small);
}

/**
 * Moves a shape by whole centimetres. They are rounded once for all of its corners: a half that is
 * not quite one would otherwise go up in some and down in others, and change the length of a side.
 */
export function translate<S extends Shape>(shape: S, dx: number, dy: number): S;
export function translate(shape: Shape, dx: number, dy: number): Shape {
  const [right, down] = [Math.round(dx), Math.round(dy)];
  const x = (n: number) => Math.round(n) + right;
  const y = (n: number) => Math.round(n) + down;
  switch (shape.type) {
    case 'rect':
      return { ...shape, x: x(shape.x), y: y(shape.y) };
    case 'circle':
      return { ...shape, cx: x(shape.cx), cy: y(shape.cy) };
    case 'polygon':
      return { ...shape, points: shape.points.map(([px, py]) => [x(px), y(py)]) };
  }
}

/** Turns a shape about its own centre. A circle is unchanged. */
export function rotateShape(shape: Shape, deg: number): Shape {
  if (shape.type === 'circle') return shape;
  return { ...shape, rotationDeg: normaliseDeg(rotationOf(shape) + deg) };
}

/** 0 up to, but not including, 360. */
export function normaliseDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}
