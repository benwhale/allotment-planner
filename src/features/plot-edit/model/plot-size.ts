/** The plot with another size, and what then stands beside it. */
import { bounds, translate, type Vec } from '@/domain/geometry';
import type { Shape } from '@/domain/types';
import type { MapTurn } from '@/map';
import type { Corner } from './form';
import { type Size, toPlot } from './shape';

const isOnItsSide = (turn: MapTurn) => turn === 90 || turn === 270;

/** Across and down as they are seen. The other way round, it gives the size of the plot itself. */
export const seenSize = ({ w, h }: Size, turn: MapTurn): Size =>
  isOnItsSide(turn) ? { w: h, h: w } : { w, h };

/**
 * The size of the plot when it is seen as large as this, and how far everything on it moves. One of
 * its corners stays where it is, with all that is measured from there.
 */
export function plotResized(
  plot: Size,
  seen: Size,
  stays: Corner,
  turn: MapTurn,
): { size: Size; by: Vec } {
  const size = seenSize(seen, turn);
  const corner = toPlot(stays, turn);
  return {
    size,
    by: { x: corner.x > 0 ? size.w - plot.w : 0, y: corner.y > 0 ? size.h - plot.h : 0 },
  };
}

/** Turned shapes are rounded to whole centimetres. */
const SLACK_CM = 1;

/** How far a shape has to move to be wholly on the plot, or at least to begin on it. */
export function wayIn(shape: Shape, plot: Size): Vec {
  const { x, y, w, h } = bounds(shape);
  const along = (from: number, size: number, room: number) => {
    const over = from + size - room;
    if (from < -SLACK_CM) return Math.ceil(-from);
    if (over > SLACK_CM) return -Math.floor(Math.min(over, Math.max(0, from)));
    return 0;
  };
  return { x: along(x, w, plot.w), y: along(y, h, plot.h) };
}

export const isOutside = (shape: Shape, plot: Size): boolean => {
  const { x, y } = wayIn(shape, plot);
  return x !== 0 || y !== 0;
};

export function movedIn(shape: Shape, plot: Size): Shape {
  const { x, y } = wayIn(shape, plot);
  return translate(shape, x, y);
}
