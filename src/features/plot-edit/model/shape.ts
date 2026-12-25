/**
 * Changes to one part of a shape that leave the rest of it where it is on the plot.
 *
 * A shape is stored upright, with an angle to turn it by about the middle of its box. Its sides are
 * straight across and down in that upright frame, so sizes are changed there.
 */
import {
  bounds,
  normaliseDeg,
  pivot,
  rotatePoint,
  rotationOf,
  translate,
  unrotatedBounds,
  type Vec,
} from '@/domain/geometry';
import type { Polygon, Shape } from '@/domain/types';
import type { MapTurn } from '@/map';

/** Which side of a box moves along an axis: -1 the left or top one, 1 the right or bottom one. */
export type Side = -1 | 0 | 1;
export interface Sides {
  x: Side;
  y: Side;
}
export interface Size {
  w: number;
  h: number;
}
/** The size of the plot. */
export type Plot = Size;

/** Nothing on a plot is narrower than this. */
export const MIN_CM = 10;

const origin: Vec = { x: 0, y: 0 };

/** The width and height of the box around a shape before it is turned. */
export const sizeOf = (shape: Shape): Size => {
  const { w, h } = unrotatedBounds(shape);
  return { w, h };
};

/** A direction on the plot, in the shape's own frame. */
export const inFrame = (shape: Shape, by: Vec): Vec => rotatePoint(by, origin, -rotationOf(shape));

/**
 * Puts a shape that was changed in its upright frame back where it belongs. It is turned about the
 * middle of its new box, which would shift the parts that did not change.
 */
function reseat<S extends Shape>(edited: S, middle: Vec): S {
  const now = pivot(edited);
  const off = { x: middle.x - now.x, y: middle.y - now.y };
  const turned = rotatePoint(off, origin, rotationOf(edited));
  return translate(edited, off.x - turned.x, off.y - turned.y);
}

/** The shape with another size. The sides opposite to those that move stay in their places. */
export function resized(shape: Shape, size: Size, sides: Sides): Shape {
  const w = Math.max(MIN_CM, Math.round(size.w));
  const h = Math.max(MIN_CM, Math.round(size.h));
  switch (shape.type) {
    case 'circle':
      return { ...shape, r: Math.round(w / 2) };
    case 'rect': {
      const x = sides.x === -1 ? shape.x + shape.w - w : shape.x;
      const y = sides.y === -1 ? shape.y + shape.h - h : shape.y;
      return reseat({ ...shape, x, y, w, h }, pivot(shape));
    }
    case 'polygon': {
      const box = unrotatedBounds(shape);
      const column = (axis: 0 | 1) => shape.points.map((p) => p[axis]);
      const xs = stretched(column(0), w - box.w, sides.x);
      const ys = stretched(column(1), h - box.h, sides.y);
      const points = xs.map((x, i): [number, number] => [x, ys[i] as number]);
      return isSound(points) ? reseat({ ...shape, points }, pivot(shape)) : shape;
    }
  }
}

/** Moves the outermost corners on one side further out or in, but not past the next ones. */
function stretched(values: number[], by: number, side: Side): number[] {
  if (side === 0 || by === 0) return values;
  const edge = side === 1 ? Math.max(...values) : Math.min(...values);
  const inner = values.filter((v) => v !== edge);
  const next =
    side === 1
      ? Math.max(edge + by, Math.max(...inner) + MIN_CM)
      : Math.min(edge - by, Math.min(...inner) - MIN_CM);
  return values.map((v) => (v === edge ? next : v));
}

/** Turned to an angle, about the middle of its box. */
export function turnedTo(shape: Shape, deg: number): Shape {
  if (shape.type === 'circle') return shape;
  const { rotationDeg: _, ...upright } = shape;
  const turn = normaliseDeg(Math.round(deg));
  return turn === 0 ? upright : { ...upright, rotationDeg: turn };
}

/** Moved back just enough that its middle is on the plot, so that nothing can be lost beside it. */
export function keptOnPlot(shape: Shape, plot: Plot): Shape {
  const { x, y, w, h } = bounds(shape);
  const over = (middle: number, limit: number) =>
    middle < 0 ? Math.ceil(-middle) : middle > limit ? Math.floor(limit - middle) : 0;
  const [dx, dy] = [over(x + w / 2, plot.w), over(y + h / 2, plot.h)];
  return dx === 0 && dy === 0 ? shape : translate(shape, dx, dy);
}

// ── Polygons ─────────────────────────────────────────────────────────────────

/** The two ends of a side, in the polygon's upright frame. Side 0 runs from corner 0 to corner 1. */
export function edgeOf({ points }: Polygon, edge: number): [Vec, Vec] {
  const at = (i: number): Vec => {
    const [x, y] = points[i % points.length] as [number, number];
    return { x, y };
  };
  return [at(edge), at(edge + 1)];
}

/** The direction straight out of a side, one centimetre long, in the upright frame. */
export function outwardOf(polygon: Polygon, edge: number): Vec {
  const [a, b] = edgeOf(polygon, edge);
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  // To the left of the way round, for corners that go round clockwise on the screen.
  const side = turnsClockwise(polygon.points) ? 1 : -1;
  return { x: ((b.y - a.y) / length) * side, y: (-(b.x - a.x) / length) * side };
}

function turnsClockwise(points: Polygon['points']): boolean {
  let doubleArea = 0;
  for (const [i, [x, y]] of points.entries()) {
    const [nextX, nextY] = points[(i + 1) % points.length] as [number, number];
    doubleArea += x * nextY - nextX * y;
  }
  return doubleArea > 0;
}

/**
 * The polygon with other corners, in its upright frame. Null when they would fold the outline over
 * itself, turn it inside out or leave a side of next to nothing.
 */
export function withPoints(polygon: Polygon, points: Polygon['points']): Polygon | null {
  const isKept = isSound(points) && turnsClockwise(points) === turnsClockwise(polygon.points);
  return isKept ? reseat({ ...polygon, points }, pivot(polygon)) : null;
}

/** Moves some of the corners, in the upright frame. */
export function withCorners(polygon: Polygon, moves: ReadonlyMap<number, Vec>): Polygon | null {
  const points = polygon.points.map(([x, y], i): [number, number] => {
    const by = moves.get(i) ?? origin;
    return [Math.round(x + by.x), Math.round(y + by.y)];
  });
  return withPoints(polygon, points);
}

/** One side moved straight out, or in when `by` is negative, with the corners at its ends. */
export function withEdgeMoved(polygon: Polygon, edge: number, by: number): Polygon | null {
  const out = outwardOf(polygon, edge);
  const move = { x: out.x * by, y: out.y * by };
  const next = (edge + 1) % polygon.points.length;
  return withCorners(
    polygon,
    new Map([
      [edge, move],
      [next, move],
    ]),
  );
}

/**
 * One corner moved, `by` in the upright frame. It goes by itself if it is `free`. Otherwise the
 * sides beside it that run straight across or down go with it, so that a square corner stays square.
 */
export function withCornerMoved(
  polygon: Polygon,
  corner: number,
  by: Vec,
  isFree = false,
): Polygon | null {
  const n = polygon.points.length;
  const moves = new Map([[corner, by]]);
  if (isFree) return withCorners(polygon, moves);
  for (const other of [(corner + n - 1) % n, (corner + 1) % n]) {
    const [a, b] = [corner, other].map((i) => polygon.points[i] as [number, number]) as [
      [number, number],
      [number, number],
    ];
    if (a[1] === b[1]) moves.set(other, { x: 0, y: by.y });
    else if (a[0] === b[0]) moves.set(other, { x: by.x, y: 0 });
  }
  return withCorners(polygon, moves);
}

/** Every side is long enough, and no two of them meet but at their ends. */
export function isSound(points: readonly (readonly [number, number])[]): boolean {
  const n = points.length;
  const at = (i: number) => points[i % n] as readonly [number, number];
  /** Which side of the line from a to b the point is on. */
  const turn = (a: number, b: number, p: number) => {
    const [[ax, ay], [bx, by], [px, py]] = [at(a), at(b), at(p)];
    return Math.sign((bx - ax) * (py - ay) - (by - ay) * (px - ax));
  };
  for (let i = 0; i < n; i++) {
    const [[ax, ay], [bx, by]] = [at(i), at(i + 1)];
    if (Math.hypot(bx - ax, by - ay) < MIN_CM / 2) return false;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // these two share a corner
      if (
        turn(i, i + 1, j) !== turn(i, i + 1, j + 1) &&
        turn(j, j + 1, i) !== turn(j, j + 1, i + 1)
      )
        return false;
    }
  }
  return true;
}

// ── As it is seen ────────────────────────────────────────────────────────────
//
// The map may be turned by quarter turns to fill the screen. The sheet and the label beside the
// finger say "left" and "top", and mean the left and top of what is on the screen.

function quarterTurns({ x, y }: Vec, turn: MapTurn): Vec {
  switch (turn) {
    case 0:
      return { x, y };
    case 90:
      return { x: 0 - y, y: x };
    case 180:
      return { x: 0 - x, y: 0 - y };
    case 270:
      return { x: y, y: 0 - x };
  }
}

/** A direction on the plot, as it is seen. */
export const toSeen = (by: Vec, turn: MapTurn): Vec => quarterTurns(by, turn);
/** A direction as it is seen, on the plot. */
export const toPlot = (by: Vec, turn: MapTurn): Vec =>
  quarterTurns(by, ((360 - turn) % 360) as MapTurn);

/** What a place is measured to. A tree is where its trunk is. */
export type Mark = 'edge' | 'middle';

/** How far a shape, or its middle, is from the left and from the top of the plot. */
export function placeOf(shape: Shape, plot: Plot, turn: MapTurn, to: Mark = 'edge'): Vec {
  const { x, y, w, h } = to === 'edge' ? bounds(shape) : { ...pivot(shape), w: 0, h: 0 };
  const left = { 0: x, 90: plot.h - y - h, 180: plot.w - x - w, 270: y }[turn];
  const top = { 0: y, 90: x, 180: plot.h - y - h, 270: plot.w - x - w }[turn];
  return { x: Math.round(left), y: Math.round(top) };
}

/** The same shape at another distance from the left, the top or both. */
export function placedAt(
  shape: Shape,
  to: Partial<Vec>,
  plot: Plot,
  turn: MapTurn,
  mark: Mark = 'edge',
): Shape {
  const at = placeOf(shape, plot, turn, mark);
  const by = toPlot({ x: (to.x ?? at.x) - at.x, y: (to.y ?? at.y) - at.y }, turn);
  return translate(shape, by.x, by.y);
}

/**
 * The sides that move when a size is typed or stepped: those seen on the right and at the bottom,
 * however the shape and the map are turned.
 */
export function farSides(shape: Shape, turn: MapTurn): Sides {
  const far = (own: Vec): Side => {
    const { x, y } = rotatePoint(own, origin, rotationOf(shape) + turn);
    return (Math.abs(x) >= Math.abs(y) ? x : y) >= 0 ? 1 : -1;
  };
  return { x: far({ x: 1, y: 0 }), y: far({ x: 0, y: 1 }) };
}
