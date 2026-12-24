/**
 * Where something that is dragged comes to rest: in line with what is around it, as far apart as
 * its neighbours are, the same size as they are, or on the grid.
 */
import type { Bounds, Vec } from '@/domain/geometry';
import type { MapTurn } from '@/map';
import type { Plot, Size } from './shape';

export type Axis = 'x' | 'y';

/** Something nearby to line up with. */
export interface Neighbour {
  name: string;
  box: Bounds;
  /** 'middle' for what is round and has no edge to speak of, such as a tree. */
  lines: 'all' | 'edges' | 'middle';
  /** Stands on the ground, so that the gap beside it means something. A path does not. */
  isSolid: boolean;
  /** Its size and angle before it was turned, when it is the same sort of thing. */
  like: { size: Size; deg: number } | null;
}

export interface Around {
  neighbours: readonly Neighbour[];
  plot: Plot;
  turn: MapTurn;
  /** How near it has to be, in centimetres. */
  reach: number;
  /** The grid. */
  step: number;
}

/** What it is in line with: a line through both at `at` on an axis. */
export interface Line {
  axis: Axis;
  at: number;
  from: number;
  to: number;
}

/** One of several equal gaps, measured along an axis. `at` is where to draw it on the other one. */
export interface Gap {
  axis: Axis;
  from: number;
  to: number;
  at: number;
}

/** Things further off than this are not what somebody is lining up with. */
const NEAR_CM = 300;
/** Closer together than this counts as touching. */
const TOUCHING_CM = 1;

const lengthOn = { x: 'w', y: 'h' } as const;
const otherAxis = { x: 'y', y: 'x' } as const;
const start = (box: Bounds, axis: Axis) => box[axis];
const middle = (box: Bounds, axis: Axis) => box[axis] + box[lengthOn[axis]] / 2;
const end = (box: Bounds, axis: Axis) => box[axis] + box[lengthOn[axis]];

/** How far apart two boxes are along an axis. Negative when they overlap there. */
const apart = (a: Bounds, b: Bounds, axis: Axis) =>
  Math.max(start(a, axis), start(b, axis)) - Math.min(end(a, axis), end(b, axis));

export function nearby(box: Bounds, neighbours: readonly Neighbour[]): Neighbour[] {
  return neighbours.filter(
    (n) => apart(box, n.box, 'x') <= NEAR_CM && apart(box, n.box, 'y') <= NEAR_CM,
  );
}

/** The candidate closest to a value, if one is close enough. */
function closest(value: number, candidates: readonly number[], reach: number): number | null {
  let best: number | null = null;
  for (const c of candidates) {
    const isNearer = best === null || Math.abs(c - value) < Math.abs(best - value);
    if (isNearer && Math.abs(c - value) <= reach) best = c;
  }
  return best;
}

const toGrid = (value: number, step: number) => Math.round(value / step) * step;

// ── Moving ───────────────────────────────────────────────────────────────────

/** The part of a thing that is lined up: its edges and middle, or only its middle. */
export type Lines = Neighbour['lines'];

/** The shift that brings a box to rest, and what it is then in line with. */
export function snapMove(
  box: Bounds,
  home: Bounds,
  lines: Lines,
  around: Around,
): { by: Vec; lines: Line[]; gaps: Gap[] } {
  const near = nearby(box, around.neighbours);
  const shift = (axis: Axis) => {
    const candidates = [
      start(home, axis) - start(box, axis),
      ...near.flatMap((n) => pairs(box, lines, n, axis).map(([own, other]) => other - own)),
      ...gapShifts(box, around, axis),
    ];
    return closest(0, candidates, around.reach) ?? gridShift(box, axis, around);
  };
  const by = { x: shift('x'), y: shift('y') };
  const at = { ...box, x: box.x + by.x, y: box.y + by.y };
  return {
    by,
    lines: [...linesThrough(at, lines, near, 'x'), ...linesThrough(at, lines, near, 'y')],
    gaps: [...equalGaps(at, around, 'x'), ...equalGaps(at, around, 'y')],
  };
}

/** The lines of a box and of a neighbour that can meet: [its own, the other's]. */
function pairs(box: Bounds, lines: Lines, n: Neighbour, axis: Axis): [number, number][] {
  const found: [number, number][] = [];
  if (lines !== 'middle' && n.lines !== 'middle') {
    found.push([start(box, axis), start(n.box, axis)], [end(box, axis), end(n.box, axis)]);
    // The far side of the plot is not something to put the near side of a bed on.
    if (n.lines === 'all') {
      found.push([start(box, axis), end(n.box, axis)], [end(box, axis), start(n.box, axis)]);
    }
  }
  if (lines !== 'edges' && n.lines !== 'edges') {
    found.push([middle(box, axis), middle(n.box, axis)]);
  }
  return found;
}

/** Counted from the side of the plot that is seen on the left or at the top. */
function gridShift(box: Bounds, axis: Axis, { plot, turn, step }: Around): number {
  const fromEnd = axis === 'x' ? turn === 180 || turn === 270 : turn === 90 || turn === 180;
  if (!fromEnd) return toGrid(start(box, axis), step) - start(box, axis);
  const from = plot[lengthOn[axis]] - end(box, axis);
  return from - toGrid(from, step);
}

function linesThrough(box: Bounds, lines: Lines, near: Neighbour[], axis: Axis): Line[] {
  const across = otherAxis[axis];
  const found: Line[] = [];
  for (const n of near) {
    const met = pairs(box, lines, n, axis).filter(([a, b]) => Math.abs(a - b) < 0.5);
    // When its edges are in line, so is its middle.
    const isMiddle = (at: number) => Math.abs(at - middle(box, axis)) < 0.5;
    const edges = met.filter(([, at]) => !isMiddle(at));
    for (const [, at] of edges.length > 0 ? edges : met) {
      const from = Math.min(start(box, across), start(n.box, across));
      const to = Math.max(end(box, across), end(n.box, across));
      const same = found.find((l) => Math.abs(l.at - at) < 0.5);
      if (same) {
        same.from = Math.min(same.from, from);
        same.to = Math.max(same.to, to);
      } else found.push({ axis, at, from, to });
    }
  }
  return found;
}

// ── Equal gaps ───────────────────────────────────────────────────────────────

interface Row {
  /** The nearest thing on each side. */
  before: Bounds | undefined;
  after: Bounds | undefined;
  /** The gaps between others in the row. */
  others: Gap[];
}

/** What stands in one row with a box along an axis, however far off. */
function rowOf(box: Bounds, { neighbours, reach }: Around, axis: Axis): Row {
  const across = otherAxis[axis];
  const isInRow = (b: Bounds) =>
    -apart(box, b, across) >= Math.min(box[lengthOn[across]], b[lengthOn[across]]) * 0.3;
  const row = neighbours
    .filter((n) => n.isSolid && isInRow(n.box))
    .map((n) => n.box)
    .sort((a, b) => start(a, axis) - start(b, axis));
  // It may overlap them a little until it has come to rest.
  const isBefore = (to: number) => to <= start(box, axis) + reach;
  const isAfter = (from: number) => from >= end(box, axis) - reach;
  const others = row.flatMap((b, i) => {
    const next = row[i + 1];
    if (!next) return [];
    const gap = gapBetween(b, next, axis);
    const isClear = isBefore(gap.to) || isAfter(gap.from);
    return gap.to - gap.from > TOUCHING_CM && isClear ? [gap] : [];
  });
  return {
    before: row
      .filter((b) => isBefore(end(b, axis)))
      .sort((a, b) => end(b, axis) - end(a, axis))[0],
    after: row.find((b) => isAfter(start(b, axis))),
    others,
  };
}

/** The gap between two boxes, drawn half way down the part where they are beside each other. */
function gapBetween(a: Bounds, b: Bounds, axis: Axis): Gap {
  const across = otherAxis[axis];
  const top = Math.max(start(a, across), start(b, across));
  const bottom = Math.min(end(a, across), end(b, across));
  return { axis, from: end(a, axis), to: start(b, axis), at: (top + bottom) / 2 };
}

/** How far a box is from what is beside it. */
function ownGaps(box: Bounds, { before, after }: Row, axis: Axis) {
  return {
    left: before && gapBetween(before, box, axis),
    right: after && gapBetween(box, after, axis),
  };
}

const widthOf = (gap: Gap) => gap.to - gap.from;

function gapShifts(box: Bounds, around: Around, axis: Axis): number[] {
  const row = rowOf(box, around, axis);
  const { left, right } = ownGaps(box, row, axis);
  const shifts: number[] = [];
  if (left && right && widthOf(left) + widthOf(right) > TOUCHING_CM * 2) {
    shifts.push((widthOf(right) - widthOf(left)) / 2);
  }
  for (const width of row.others.map(widthOf)) {
    if (left) shifts.push(width - widthOf(left));
    if (right) shifts.push(widthOf(right) - width);
  }
  return shifts;
}

/** The gaps on either side of a box that match each other or one further along the row. */
function equalGaps(box: Bounds, around: Around, axis: Axis): Gap[] {
  const row = rowOf(box, around, axis);
  const { left, right } = ownGaps(box, row, axis);
  const own = [left, right].filter((g): g is Gap => g !== undefined && widthOf(g) > TOUCHING_CM);
  const isSame = (a: Gap, b: Gap) => Math.abs(widthOf(a) - widthOf(b)) <= 1;
  const matched = own.filter((g) => [...own, ...row.others].some((o) => o !== g && isSame(o, g)));
  return [...matched, ...row.others.filter((o) => matched.some((g) => isSame(o, g)))];
}

// ── One side or one corner ───────────────────────────────────────────────────

/** Edges to put a side on that runs across an axis. */
export const edgesOn = (near: readonly Neighbour[], axis: Axis): number[] =>
  near.filter((n) => n.lines !== 'middle').flatMap((n) => [start(n.box, axis), end(n.box, axis)]);

/** A place on one axis: on one of some lines, or else on the grid. */
export const snapTo = (value: number, lines: readonly number[], { reach, step }: Around): number =>
  closest(value, lines, reach) ?? toGrid(value, step);

/** The lines through a side of a box, or through a corner, that others share. */
export function linesAt(at: number, axis: Axis, part: Bounds, near: readonly Neighbour[]): Line[] {
  const across = otherAxis[axis];
  const met = near.filter((n) => edgesOn([n], axis).some((edge) => Math.abs(edge - at) < 0.5));
  if (met.length === 0) return [];
  const boxes = [part, ...met.map((n) => n.box)];
  const from = Math.min(...boxes.map((b) => start(b, across)));
  const to = Math.max(...boxes.map((b) => end(b, across)));
  return [{ axis, at, from, to }];
}

// ── Turning ──────────────────────────────────────────────────────────────────

const STEP_DEG = 15;
/** A quarter turn pulls from further off than the other steps do, and the angle of a neighbour less. */
const RIGHT_REACH_DEG = 10;
const LIKE_REACH_DEG = 4;

const quarters = [0, 90, 180, 270, 360];

/** An angle that is straight, the same as a neighbour's, or a multiple of 15 degrees. */
export function snapTurn(deg: number, neighbours: readonly Neighbour[]): number {
  const like = neighbours.flatMap((n) =>
    n.like && n.like.deg % 90 !== 0 ? quarters.map((q) => ((n.like?.deg ?? 0) % 90) + q) : [],
  );
  const off = (angle: number) => Math.abs(angle - deg);
  const same = closest(deg, like, LIKE_REACH_DEG);
  const right = closest(deg, quarters, RIGHT_REACH_DEG);
  // The beds of a plot that is a little out of square stand close to a quarter turn themselves.
  const isSame = same !== null && (right === null || off(same) < off(right));
  return (isSame ? same : (right ?? toGrid(deg, STEP_DEG))) % 360;
}
