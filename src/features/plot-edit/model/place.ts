/** Where something new comes to stand: close to where it was asked for, and on top of nothing. */
import { bounds, gapBetween, overlaps, pivot, translate, type Vec } from '@/domain/geometry';
import type { Shape } from '@/domain/types';
import type { MapTurn } from '@/map';
import { keptOnPlot, type Plot, toPlot } from './shape';

export interface Ground {
  plot: Plot;
  /** What stands there already. Paths and the leaves of trees are not in the way. */
  taken: readonly Shape[];
}

/** Room to walk past. */
export const PATH_CM = 40;
const GRID_CM = 10;
const STEP_CM = 20;
const REACH_CM = 600;

/** Whether a shape is wholly on the plot, and as far as `gap` from everything that stands there. */
export function isFree(shape: Shape, { plot, taken }: Ground, gap = 0): boolean {
  const { x, y, w, h } = bounds(shape);
  if (x < 0 || y < 0 || x + w > plot.w || y + h > plot.h) return false;
  return taken.every((other) => {
    // The boxes round them settle most of it, and cost next to nothing.
    const b = bounds(other);
    const across = Math.max(b.x - (x + w), x - (b.x + b.w));
    const down = Math.max(b.y - (y + h), y - (b.y + b.h));
    if (Math.max(across, down) >= gap) return true;
    return gap > 0 ? gapBetween(shape, other) >= gap : !overlaps(shape, other);
  });
}

/** Steps away from a point in every direction, the shortest first. */
function* stepsFrom(reach: number): Generator<Vec> {
  const n = Math.floor(reach / STEP_CM);
  const line = Array.from({ length: n * 2 + 1 }, (_, i) => (i - n) * STEP_CM);
  yield* line
    .flatMap((y) => line.map((x) => ({ x, y })))
    .filter(({ x, y }) => Math.hypot(x, y) <= reach)
    .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
}

/**
 * Puts a shape as close to a point as there is room for it: with a path all round if it can be,
 * then without one. Where there is no room at all it lies on top of what is there, at the point
 * itself, for the user to decide.
 */
export function placedNear(shape: Shape, at: Vec, ground: Ground): Shape {
  const middle = pivot(shape);
  const { x, y } = bounds(shape);
  const onGrid = (from: number, by: number) =>
    Math.round((from + by) / GRID_CM) * GRID_CM - Math.round(from);
  const here = translate(shape, onGrid(x, at.x - middle.x), onGrid(y, at.y - middle.y));
  for (const gap of [PATH_CM, 0]) {
    for (const step of stepsFrom(REACH_CM)) {
      const there = translate(here, step.x, step.y);
      if (isFree(there, ground, gap)) return there;
    }
  }
  return keptOnPlot(here, ground.plot);
}

/** Beside something, for a copy of it: to the right or below as they are seen, if there is room. */
export function placedBeside(shape: Shape, ground: Ground, turn: MapTurn): Shape {
  const { w, h } = bounds(shape);
  const sides = [
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
    { x: 0, y: -1 },
  ].map((seen) => toPlot(seen, turn));
  const places = sides.map(({ x, y }) =>
    translate(shape, Math.round(x * (w + PATH_CM)), Math.round(y * (h + PATH_CM))),
  );
  // Rather on another side with room to walk past than squeezed in on the first.
  const free = [PATH_CM, 0].flatMap((gap) => places.filter((p) => isFree(p, ground, gap)));
  return free[0] ?? placedNear(shape, pivot(shape), ground);
}
