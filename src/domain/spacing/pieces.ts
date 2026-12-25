/** Where a support stands: its canes, posts and stakes, for drawing it and for counting them. */
import { rotatePoint, type Vec } from '../geometry';
import type { Support } from '../types';
import type { Fit } from './fit';
import { ORIGIN } from './spans';

/** What stands by itself: a wigwam, a double row, or the net along one row. */
export interface SupportPiece {
  /** Its middle, in the same coordinates as the plants. */
  at: Vec;
  /** The way that its length runs, as `rowDirectionDeg`. */
  deg: number;
  lengthCm: number;
  /** 0 for what stands in one line. */
  widthCm: number;
  /** Where its canes, posts or stakes go into the ground, from the middle, its length along x. */
  feet: Vec[];
}

/** Posts of a net stand at most this far apart, and those of wires as the RHS has them. */
const POST_EVERY_CM = { net: 180, wires: 360 } as const;
/** RHS on broad beans: stakes at the corners and every 1.2 m along the sides. */
const STAKE_EVERY_CM = 120;
const HOOP_EVERY_CM = 100;
const STICK_EVERY_CM = 20;

/**
 * The pieces of a support, for plants as they are set out. None for a crop that stands by itself or
 * goes up something that is there already, and for what is scattered, which has no places.
 */
export function supportPieces(support: Support, fit: Fit): SupportPiece[] {
  const { rings, inRowCm, rowDirectionDeg: deg } = fit;
  if (support === 'none' || support === 'existing' || fit.positions.length === 0) return [];
  if (support === 'wigwam' && rings) {
    return rings.map(({ at, acrossCm, canes }) => ({
      at,
      deg: 0,
      lengthCm: acrossCm,
      widthCm: acrossCm,
      feet: Array.from({ length: canes }, (_, i) => onRing(acrossCm / 2, i / canes)),
    }));
  }
  const rows = levelRows(fit);
  const half = inRowCm / 2;
  switch (support) {
    // Without rings the plants stand in rows, because they were set out before it was picked.
    case 'wigwam':
    case 'double-row':
      return inTwos(rows).map((pair) => pieceFrom(pair.flat(), pair.flat(), deg));
    case 'arch':
      return inTwos(rows).map((pair) => {
        const sides = pair.map(levelOf);
        const [from, to] = spanOf(pair.flat(), half);
        const hoops = evenly(from, to, HOOP_EVERY_CM);
        return pieceFrom(
          corners(from, to, sides),
          sides.flatMap((y) => at(hoops, y)),
          deg,
        );
      });
    case 'net':
    case 'wires':
    case 'sticks':
      return rows.map((row) => {
        const y = levelOf(row);
        const [from, to] = spanOf(row, half);
        const apart = support === 'sticks' ? STICK_EVERY_CM : POST_EVERY_CM[support];
        return pieceFrom(corners(from, to, [y]), at(evenly(from, to, apart), y), deg);
      });
    case 'stakes-and-string': {
      const [from, to] = spanOf(rows.flat(), half);
      const levels = rows.map(levelOf);
      const reach = rows.length > 1 ? fit.betweenRowCm / 4 : half;
      const sides = [Math.min(...levels) - reach, Math.max(...levels) + reach];
      const stakes = sides.flatMap((y) => at(evenly(from, to, STAKE_EVERY_CM), y));
      return [pieceFrom(corners(from, to, sides), stakes, deg)];
    }
    case 'canes':
    case 'strings':
    case 'cage':
      return [pieceFrom(rows.flat(), rows.flat(), deg)];
  }
}

/** A place on a ring round the origin, from the top on and all the way round for 0 to 1. */
function onRing(radius: number, share: number): Vec {
  const turn = 2 * Math.PI * share - Math.PI / 2;
  return { x: Math.cos(turn) * radius, y: Math.sin(turn) * radius };
}

/** The plants row by row, turned so that the rows lie level. */
function levelRows({ positions, rowDirectionDeg }: Fit): Vec[][] {
  const rows = new Map<number, Vec[]>();
  for (const { row, x, y } of positions) {
    const level = rotatePoint({ x, y }, ORIGIN, -rowDirectionDeg);
    rows.set(row, [...(rows.get(row) ?? []), level]);
  }
  return [...rows.values()].sort((a, b) => levelOf(a) - levelOf(b));
}

const levelOf = (row: readonly Vec[]): number => row[0]?.y ?? 0;

const inTwos = (rows: readonly Vec[][]): Vec[][][] =>
  Array.from({ length: Math.ceil(rows.length / 2) }, (_, i) => rows.slice(2 * i, 2 * i + 2));

/** From the first plant to the last, and as far past both as goes with a plant. */
function spanOf(row: readonly Vec[], past: number): [number, number] {
  const xs = row.map(({ x }) => x);
  return [Math.min(...xs) - past, Math.max(...xs) + past];
}

/** Both ends, and enough places between them that none is further from the next than this. */
function evenly(from: number, to: number, apart: number): number[] {
  const steps = Math.max(1, Math.ceil((to - from) / apart));
  return Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
}

const at = (xs: readonly number[], y: number): Vec[] => xs.map((x) => ({ x, y }));

const corners = (from: number, to: number, levels: readonly number[]): Vec[] =>
  levels.flatMap((y) => at([from, to], y));

/** A piece round these points, with its feet as they go into the ground when it lies level. */
function pieceFrom(around: readonly Vec[], feet: readonly Vec[], deg: number): SupportPiece {
  const [left, right] = spanOf(around, 0);
  const ys = around.map(({ y }) => y);
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
  return {
    at: rotatePoint(middle, ORIGIN, deg),
    deg,
    lengthCm: right - left,
    widthCm: bottom - top,
    feet: feet.map(({ x, y }) => ({ x: x - middle.x, y: y - middle.y })),
  };
}
