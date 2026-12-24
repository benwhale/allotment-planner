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
import { type Plot, sizeOf } from './shape';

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
  plot: Plot,
  turn: MapTurn,
): { across: Line; down: Line } {
  const { w, h } = sizeOf(shape);
  const own = isSideways(shape, turn)
    ? { across: { x: 0, y: h + gapAcross }, down: { x: w + gapDown, y: 0 } }
    : { across: { x: w + gapAcross, y: 0 }, down: { x: 0, y: h + gapDown } };
  /** To the right and down, unless the number that is wanted only fits the other way. */
  const line = (step: Vec, axis: 'x' | 'y', wanted: number): Line => {
    const along = rotatePoint(step, origin, rotationOf(shape));
    const isForwards = rotatePoint(along, origin, turn)[axis] >= 0;
    const back = { x: -along.x, y: -along.y };
    const [first, second] = (isForwards ? [along, back] : [back, along]).map((s) => ({
      step: s,
      room: fitting(shape, s, plot),
    })) as [Line, Line];
    return first.room >= Math.min(wanted, second.room) ? first : second;
  };
  return { across: line(own.across, 'x', across), down: line(own.down, 'y', down) };
}

/** How many there can be in a line, with the thing itself, before one hangs over the edge. */
function fitting(shape: Shape, step: Vec, plot: Plot): number {
  let count = 1;
  while (count < MOST && isOnPlot(moved(shape, step, count), plot)) count++;
  return count;
}

const moved = (shape: Shape, { x, y }: Vec, times: number): Shape =>
  translate(shape, Math.round(x * times), Math.round(y * times));

const isOnPlot = (shape: Shape, plot: Plot): boolean => {
  const { x, y, w, h } = bounds(shape);
  // Rounding a turned shape to whole centimetres may take it a centimetre over.
  return x >= -1 && y >= -1 && x + w <= plot.w + 1 && y + h <= plot.h + 1;
};

/** The most that fit on the plot in each direction. */
export function roomFor(shape: Shape, grid: Grid, plot: Plot, turn: MapTurn) {
  // As many as there could be shows which way there is more room.
  const { across, down } = linesOf(shape, { ...grid, across: MOST, down: MOST }, plot, turn);
  return { across: across.room, down: down.room };
}

/** The copies, row by row, without the thing itself. */
export function copiesOf(shape: Shape, grid: Grid, plot: Plot, turn: MapTurn): Shape[] {
  const { across, down } = linesOf(shape, grid, plot, turn);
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
  return copies;
}
