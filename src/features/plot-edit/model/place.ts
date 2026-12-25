/** Where something new comes to stand: close to where it was asked for, and on top of nothing. */
import { bounds, gapBetween, overlaps, pivot, translate, type Vec } from '@/domain/geometry';
import type { Shape } from '@/domain/types';
import type { MapTurn } from '@/map';
import { type Plot, toPlot } from './shape';

/**
 * What a thing needs of the plot. A bed or a shed needs all the ground that it covers. Paths and
 * grass lie under other things, and a tree has room under it, so these are only in the way of their
 * own sort, and only where their middles meet: that is where a tree has its trunk.
 */
export type Footing = 'solid' | 'ground' | 'tree';

/** The plot as it is for things of one footing. */
export interface Ground {
  plot: Plot;
  footing: Footing;
  /** What stands there that is in their way. */
  taken: readonly Shape[];
}

/** Room to walk past. */
export const PATH_CM = 40;
const TRUNK_CM = 10;
const GRID_CM = 10;
const STEP_CM = 20;
const REACH_CM = 600;

const middleOf = (shape: Shape): Shape => {
  const { x, y } = pivot(shape);
  return { type: 'circle', cx: x, cy: y, r: TRUNK_CM };
};

/** The part of a thing that has to be on the plot. The leaves of a tree may reach over its edge. */
export const footOf = (shape: Shape, { footing }: Ground): Shape =>
  footing === 'tree' ? middleOf(shape) : shape;

/** Whether a shape is as far as `gap` from everything that is in its way. */
export function isClear(shape: Shape, { footing, taken }: Ground, gap = 0): boolean {
  const own = (whole: Shape) => (footing === 'solid' ? whole : middleOf(whole));
  const here = own(shape);
  const { x, y, w, h } = bounds(here);
  return taken.every((whole) => {
    const other = own(whole);
    // The boxes round them settle most of it, and cost next to nothing.
    const b = bounds(other);
    const across = Math.max(b.x - (x + w), x - (b.x + b.w));
    const down = Math.max(b.y - (y + h), y - (b.y + b.h));
    if (Math.max(across, down) >= gap) return true;
    return gap > 0 ? gapBetween(here, other) >= gap : !overlaps(here, other);
  });
}

function isWithin(shape: Shape, plot: Plot): boolean {
  const { x, y, w, h } = bounds(shape);
  return x >= 0 && y >= 0 && x + w <= plot.w && y + h <= plot.h;
}

const isFree = (shape: Shape, ground: Ground, gap: number): boolean =>
  isWithin(footOf(shape, ground), ground.plot) && isClear(shape, ground, gap);

/** Steps away from a point in every direction, the shortest first. */
function* stepsFrom(reach: number): Generator<Vec> {
  const n = Math.floor(reach / STEP_CM);
  const line = Array.from({ length: n * 2 + 1 }, (_, i) => (i - n) * STEP_CM);
  yield* line
    .flatMap((y) => line.map((x) => ({ x, y })))
    .filter(({ x, y }) => Math.hypot(x, y) <= reach)
    .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
}

/** On the grid, with its middle as close to a point as the edges of the plot allow. */
function centredAt(shape: Shape, at: Vec, plot: Plot): Shape {
  const middle = pivot(shape);
  const { x, y, w, h } = bounds(shape);
  /** How far to move it along one side of the plot, to begin on the grid and to end on the plot. */
  const by = (from: number, step: number, size: number, plotSize: number) => {
    const most = Math.max(0, Math.floor((plotSize - size) / GRID_CM) * GRID_CM);
    const to = Math.round((from + step) / GRID_CM) * GRID_CM;
    return Math.min(most, Math.max(0, to)) - Math.round(from);
  };
  return translate(shape, by(x, at.x - middle.x, w, plot.w), by(y, at.y - middle.y, h, plot.h));
}

/** The free place closest to a point: with a path all round if it can be, or else without one. */
function freeNear(shape: Shape, at: Vec, ground: Ground): Shape | undefined {
  const here = centredAt(shape, at, ground.plot);
  for (const gap of [PATH_CM, 0]) {
    for (const step of stepsFrom(REACH_CM)) {
      const there = translate(here, step.x, step.y);
      if (isFree(there, ground, gap)) return there;
    }
  }
  return undefined;
}

/**
 * Puts a shape as close to a point as there is room for it. Where there is none it lies on top of
 * what is there, at the point itself, for the user to decide. It is on the plot wherever the point
 * is.
 */
export const placedNear = (shape: Shape, at: Vec, ground: Ground): Shape =>
  freeNear(shape, at, ground) ?? centredAt(shape, at, ground.plot);

/** Each way to go from a thing as it is seen, in the order in which a copy tries them. */
const beside: readonly Vec[] = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
];
const aslant: readonly Vec[] = [
  { x: 1, y: 1 },
  { x: -1, y: 1 },
  { x: 1, y: -1 },
  { x: -1, y: -1 },
];

/**
 * For a copy of something: to the right or below as they are seen, or else wherever there is room
 * for it. Where there is none it lies partly over the first, so that both can be seen. It is never
 * exactly on the first, where nobody would find it.
 */
export function placedBeside(shape: Shape, ground: Ground, turn: MapTurn): Shape {
  const { plot } = ground;
  const { w, h } = bounds(shape);
  const moved = (ways: readonly Vec[], across: number, down: number) =>
    ways.map((seen) => {
      const { x, y } = toPlot(seen, turn);
      return translate(shape, Math.round(x * across), Math.round(y * down));
    });
  const places = moved(beside, w + PATH_CM, h + PATH_CM);
  // Rather on another side with room to walk past than squeezed in on the first.
  const free = [PATH_CM, 0].flatMap((gap) => places.filter((p) => isFree(p, ground, gap)));
  const partlyOver = [...moved(aslant, PATH_CM, PATH_CM), ...moved(beside, PATH_CM, PATH_CM)];
  return (
    // And rather with all its leaves over the plot than over the neighbour's.
    free.find((p) => isWithin(p, plot)) ??
    free[0] ??
    freeNear(shape, pivot(shape), { ...ground, taken: [...ground.taken, shape] }) ??
    partlyOver.find((p) => isWithin(footOf(p, ground), plot)) ??
    (partlyOver[0] as Shape)
  );
}
