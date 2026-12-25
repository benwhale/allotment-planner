/** Copies of a thing in rows, such as nine beds alike. */
import {
  bounds,
  isSideways,
  rotatePoint,
  rotationOf,
  translate,
  type Vec,
} from '@/domain/geometry';
import type { Shape } from '@/domain/types';
import type { MapTurn } from '@/map';
import { footOf, type Ground } from './place';
import { sizeOf } from './shape';

/** Rows and columns with the thing itself, as they are seen on the screen. */
export interface Grid {
  across: number;
  down: number;
  gapAcross: number;
  gapDown: number;
}

/** More than this in a row is a slip of the finger. */
export const MOST = 12;

const origin: Vec = { x: 0, y: 0 };

const moved = (shape: Shape, { x, y }: Vec, times: number): Shape =>
  translate(shape, Math.round(x * times), Math.round(y * times));

// ── The edges of the plot ────────────────────────────────────────────────────

/** How far a thing hangs over each side of the plot. Less than nothing where it does not. */
function overhang(shape: Shape, ground: Ground): number[] {
  const { x, y, w, h } = bounds(footOf(shape, ground));
  return [-x, -y, x + w - ground.plot.w, y + h - ground.plot.h];
}

/** Whether a copy is on the plot, or no further over an edge than the first one is itself. */
function staysOn(ground: Ground, shape: Shape): (copy: Shape) => boolean {
  // Rounding a turned shape to whole centimetres may take it a centimetre over.
  const most = overhang(shape, ground).map((over) => Math.max(1, over));
  return (copy) => overhang(copy, ground).every((over, side) => over <= (most[side] as number));
}

// ── Rows ─────────────────────────────────────────────────────────────────────

interface Line {
  /** From one copy to the next. */
  step: Vec;
  /** How many there is room for, with the thing itself. */
  room: number;
}

/** The two directions of the grid, across and down as they are seen, along the sides of the thing. */
function linesOf(
  shape: Shape,
  { across, down, gapAcross, gapDown }: Grid,
  ground: Ground,
  turn: MapTurn,
): { across: Line; down: Line } {
  const { w, h } = sizeOf(shape);
  const own = isSideways(shape, turn)
    ? { across: { x: 0, y: h + gapAcross }, down: { x: w + gapDown, y: 0 } }
    : { across: { x: w + gapAcross, y: 0 }, down: { x: 0, y: h + gapDown } };
  const isOn = staysOn(ground, shape);
  /** How many there can be in a line, with the thing itself. */
  const fitting = (step: Vec): number => {
    let count = 1;
    while (count < MOST && isOn(moved(shape, step, count))) count++;
    return count;
  };
  /** To the right and down, unless the number that is wanted only fits the other way. */
  const line = (step: Vec, axis: 'x' | 'y', wanted: number): Line => {
    const along = rotatePoint(step, origin, rotationOf(shape));
    const isForwards = rotatePoint(along, origin, turn)[axis] >= 0;
    const back = { x: -along.x, y: -along.y };
    const [first, second] = (isForwards ? [along, back] : [back, along]).map((s) => ({
      step: s,
      room: fitting(s),
    })) as [Line, Line];
    return first.room >= Math.min(wanted, second.room) ? first : second;
  };
  return { across: line(own.across, 'x', across), down: line(own.down, 'y', down) };
}

/** The most that fit on the plot in each direction. */
export function roomFor(shape: Shape, grid: Grid, ground: Ground, turn: MapTurn) {
  // As many as there could be shows which way there is more room.
  const { across, down } = linesOf(shape, { ...grid, across: MOST, down: MOST }, ground, turn);
  return { across: across.room, down: down.room };
}

/**
 * The copies, row by row, without the thing itself. The rows of something that is turned leave the
 * plot aslant, so there are fewer where the corners of the grid would be over its edge.
 */
export function copiesOf(shape: Shape, grid: Grid, ground: Ground, turn: MapTurn): Shape[] {
  const { across, down } = linesOf(shape, grid, ground, turn);
  const copies: Shape[] = [];
  for (let row = 0; row < grid.down; row++) {
    for (let column = 0; column < grid.across; column++) {
      if (row === 0 && column === 0) continue;
      const by = {
        x: across.step.x * column + down.step.x * row,
        y: across.step.y * column + down.step.y * row,
      };
      copies.push(moved(shape, by, 1));
    }
  }
  return copies.filter(staysOn(ground, shape));
}
