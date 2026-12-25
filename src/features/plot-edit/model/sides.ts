/** The sides of a shape with corners of its own, each with a letter: what a tape can measure. */
import { rotatePoint, rotationOf, translate, unrotatedBounds, type Vec } from '@/domain/geometry';
import type { Polygon } from '@/domain/types';
import type { MapTurn } from '@/map';
import { edgeOf, MIN_CM, withCorners, withPoints } from './shape';

/** Enough for any bed, and few enough to find each of them on a phone. */
export const MOST_CORNERS = 12;

/** Side A runs from the first corner to the second. */
export const letterOf = (side: number): string => String.fromCharCode(65 + side);

/** In whole centimetres. */
export function lengthOf(polygon: Polygon, side: number): number {
  const [a, b] = edgeOf(polygon, side);
  return Math.round(Math.hypot(b.x - a.x, b.y - a.y));
}

const isSquare = (a: Vec, b: Vec) =>
  Math.abs(a.x * b.x + a.y * b.y) < 0.01 * Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y);

/** One end of a side that can move along it. */
interface End {
  /** 1 for the end that is reached last, going round. */
  step: 1 | -1;
  /** The corners that move: one, or both of a side that stands square on this one. */
  corners: number[];
  /** The other side that gets another length by it. */
  costs: number;
  /** The whole shape gets another size by it. */
  isOuter: boolean;
}

function endsOf(polygon: Polygon, side: number): End[] {
  const { points } = polygon;
  const n = points.length;
  const round = (i: number) => ((i % n) + n) % n;
  const own = along(polygon, side);
  const box = unrotatedBounds(polygon);
  return ([1, -1] as const).map((step) => {
    const corner = round(step === 1 ? side + 1 : side);
    const [x, y] = points[corner] as [number, number];
    const isTogether = isSquare(own, along(polygon, round(side + step)));
    const isAtEdge =
      (own.y === 0 && (x === box.x || x === box.x + box.w)) ||
      (own.x === 0 && (y === box.y || y === box.y + box.h));
    return {
      step,
      corners: isTogether ? [corner, round(corner + step)] : [corner],
      costs: round(side + (isTogether ? step * 2 : step)),
      isOuter: isTogether && isAtEdge,
    };
  });
}

/** From one end of a side to the other. */
function along(polygon: Polygon, side: number): Vec {
  const [a, b] = edgeOf(polygon, side);
  return { x: b.x - a.x, y: b.y - a.y };
}

/** Whether an end is the one that is seen on the right or at the bottom. */
function isFar(polygon: Polygon, side: number, { step }: End, turn: MapTurn): boolean {
  const seen = rotatePoint(along(polygon, side), { x: 0, y: 0 }, rotationOf(polygon) + turn);
  return (Math.abs(seen.x) >= Math.abs(seen.y) - 1e-6 ? seen.x : seen.y) * step > 0;
}

/**
 * One side with another length. One of its ends moves along it, together with the side that stands
 * square on it there, so that a square corner stays square. That changes the length of one more
 * side, so the end that moves is one that leaves alone what was typed before: `typed` has the sides
 * in that order. If there is a choice still, the size of the whole stays as it is, and otherwise the
 * end moves that is seen on the right or at the bottom.
 *
 * Null when no outline like this one has such a side.
 */
export function withSideLength(
  polygon: Polygon,
  side: number,
  cm: number,
  { typed, turn }: { typed: readonly number[]; turn: MapTurn },
): Polygon | null {
  const wanted = Math.max(MIN_CM, cm);
  const present = lengthOf(polygon, side);
  if (wanted === present) return polygon;
  const cost = (end: End) =>
    typed.lastIndexOf(end.costs) * 4 +
    (end.isOuter ? 2 : 0) +
    (isFar(polygon, side, end, turn) ? 0 : 1);
  const [one, other] = endsOf(polygon, side).sort((a, b) => cost(a) - cost(b)) as [End, End];
  const next =
    withEndMoved(polygon, side, one, wanted, turn) ??
    withEndMoved(polygon, side, other, wanted, turn);
  if (next) return next;
  // Neither will do, as when the long side of an L becomes shorter than its arms. Both give some.
  const [a, b] = [lengthOf(polygon, one.costs), lengthOf(polygon, other.costs)];
  const between = present + Math.round(((wanted - present) * a) / (a + b));
  const halfway = withEndMoved(polygon, side, one, between, turn);
  const shared = halfway && withEndMoved(halfway, side, other, wanted, turn);
  const isWide = (s: number) => shared !== null && lengthOf(shared, s) >= MIN_CM;
  return isWide(one.costs) && isWide(other.costs) ? shared : null;
}

/**
 * The left and the top edge stay where they are, as they do for the size of a rectangle. When it has
 * to be one of them that moves, everything else goes the other way instead.
 */
function withEndMoved(
  polygon: Polygon,
  side: number,
  end: End,
  wanted: number,
  turn: MapTurn,
): Polygon | null {
  const { step, corners, costs } = end;
  const own = along(polygon, side);
  const move = stepAlong(
    own,
    (wanted - lengthOf(polygon, side)) * step,
    (m) => Math.hypot(own.x + m.x * step, own.y + m.y * step) - wanted,
  );
  const next = withCorners(polygon, new Map(corners.map((corner) => [corner, move])));
  if (!next || isReversed(along(polygon, costs), along(next, costs))) return null;
  if (!end.isOuter || isFar(polygon, side, end, turn)) return next;
  const { x, y } = rotatePoint(move, { x: 0, y: 0 }, rotationOf(polygon));
  return translate(next, -x, -y);
}

/** A side that runs the other way than before: an L has become the L with another missing corner. */
const isReversed = (was: Vec, is: Vec) => was.x * is.x + was.y * is.y <= 0;

/** So far along a line, to the whole centimetre next to that which is least out of place. */
function stepAlong(line: Vec, by: number, error: (move: Vec) => number): Vec {
  const share = by / Math.hypot(line.x, line.y);
  const [x, y] = [Math.round(line.x * share), Math.round(line.y * share)];
  const around = [0, -1, 1].flatMap((dx) => [0, -1, 1].map((dy) => ({ x: x + dx, y: y + dy })));
  return around.reduce((best, move) =>
    Math.abs(error(move)) < Math.abs(error(best)) - 1e-9 ? move : best,
  );
}

// ── Corners ──────────────────────────────────────────────────────────────────

/** One more corner in the middle of a side, which stays straight until the corner is moved. */
export function withCornerAdded(polygon: Polygon, side: number): Polygon | null {
  const { points } = polygon;
  if (points.length >= MOST_CORNERS || lengthOf(polygon, side) < MIN_CM * 2) return null;
  const [a, b] = edgeOf(polygon, side);
  const middle: [number, number] = [Math.round((a.x + b.x) / 2), Math.round((a.y + b.y) / 2)];
  return { ...polygon, points: points.toSpliced(side + 1, 0, middle) };
}

/** One corner less. The two sides that met in it become one. */
export function withoutCorner(polygon: Polygon, corner: number): Polygon | null {
  const { points } = polygon;
  if (points.length <= 3) return null;
  return withPoints(polygon, points.toSpliced(corner, 1));
}
