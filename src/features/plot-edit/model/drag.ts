/** What becomes of a shape while a finger drags one of its handles, or the whole of it. */
import {
  type Bounds,
  bounds,
  normaliseDeg,
  outline,
  pivot,
  rotatePoint,
  rotationOf,
  translate,
  type Vec,
} from '@/domain/geometry';
import type { Polygon, Shape } from '@/domain/types';
import type { Grip } from './handles';
import {
  inFrame,
  keptOnPlot,
  outwardOf,
  resized,
  type Side,
  type Sides,
  type Size,
  sizeOf,
  turnedTo,
  withCornerMoved,
  withEdgeMoved,
} from './shape';
import {
  type Around,
  type Axis,
  edgesOn,
  type Gap,
  type Line,
  type Lines,
  linesAt,
  nearby,
  snapMove,
  snapTo,
  snapTurn,
} from './snapping';

export interface Dragged {
  shape: Shape;
  /** What it is in line with. */
  lines: Line[];
  gaps: Gap[];
  /** The neighbour that it now has the size or the angle of. */
  same: string | null;
}

/** From where the finger was when the drag began to where it is, on the plot. */
export interface Pull {
  from: Vec;
  to: Vec;
}

/**
 * The shape after a drag, worked out from how it was before. Null when the drag would fold a
 * polygon over itself, and the shape should stay as it was a moment ago.
 */
export function dragged(
  grip: Grip,
  base: Shape,
  pull: Pull,
  around: Around,
  { lines = 'all', isFreed = false }: { lines?: Lines; isFreed?: boolean } = {},
): Dragged | null {
  const by = { x: pull.to.x - pull.from.x, y: pull.to.y - pull.from.y };
  switch (grip.type) {
    case 'move':
      return moved(base, by, around, lines);
    case 'size':
      return sized(base, grip.sides, by, around);
    case 'turn':
      return turned(base, pull, around);
    case 'edge':
      return base.type === 'polygon' ? edgeMoved(base, grip.edge, by, around) : null;
    case 'corner':
      return base.type === 'polygon' ? cornerMoved(base, grip.corner, by, around, isFreed) : null;
  }
}

const shifted = (box: Bounds, by: Vec): Bounds => ({ ...box, x: box.x + by.x, y: box.y + by.y });

function moved(base: Shape, by: Vec, around: Around, lines: Lines): Dragged {
  // What is lined up by its middle also has its middle on the grid.
  const home = lines === 'middle' ? pointAt(pivot(base)) : bounds(base);
  const snap = snapMove(shifted(home, by), home, lines, around);
  const wanted = translate(base, by.x + snap.by.x, by.y + snap.by.y);
  const shape = keptOnPlot(wanted, around.plot);
  // At the edge of the plot it no longer stands where the lines are.
  const isHeld = shape !== wanted;
  return {
    shape,
    lines: isHeld ? [] : snap.lines,
    gaps: isHeld ? [] : snap.gaps,
    same: null,
  };
}

function turned(base: Shape, { from, to }: Pull, { neighbours }: Around): Dragged {
  const middle = pivot(base);
  const angle = (p: Vec) => (Math.atan2(p.y - middle.y, p.x - middle.x) * 180) / Math.PI;
  const deg = snapTurn(normaliseDeg(rotationOf(base) + angle(to) - angle(from)), neighbours);
  const like = deg % 90 === 0 ? undefined : neighbours.find((n) => n.like?.deg === deg);
  return { shape: turnedTo(base, deg), lines: [], gaps: [], same: like?.name ?? null };
}

// ── Sizes ────────────────────────────────────────────────────────────────────

/** Which way one of a shape's own sides faces on the plot, when that is straight across or down. */
function facing(shape: Shape, own: Vec): { axis: Axis; side: Side } | null {
  const { x, y } = rotatePoint(own, { x: 0, y: 0 }, rotationOf(shape));
  if (Math.abs(x) > 0.9999) return { axis: 'x', side: x > 0 ? 1 : -1 };
  if (Math.abs(y) > 0.9999) return { axis: 'y', side: y > 0 ? 1 : -1 };
  return null;
}

const lengthOn = { x: 'w', y: 'h' } as const;

function sized(base: Shape, sides: Sides, by: Vec, around: Around): Dragged {
  const own = inFrame(base, by);
  const before = sizeOf(base);
  const near = nearby(bounds(base), around.neighbours);
  const alike = near.flatMap((n) => (n.like ? [{ name: n.name, size: n.like.size }] : []));
  // A circle grows on both sides of its middle.
  const factor = base.type === 'circle' ? 2 : 1;

  const along = (axis: Axis): number => {
    const side = sides[axis];
    const length = before[lengthOn[axis]];
    if (side === 0) return length;
    const wanted = length + own[axis] * side * factor;
    const candidates = [length, ...alike.flatMap(({ size }) => [size.w, size.h])];
    const face =
      base.type === 'rect' && facing(base, axis === 'x' ? { x: side, y: 0 } : { x: 0, y: side });
    if (face) {
      const box = bounds(base);
      // The side opposite stays where it is.
      const fixed = face.side === 1 ? box[face.axis] : box[face.axis] + box[lengthOn[face.axis]];
      candidates.push(...edgesOn(near, face.axis).map((edge) => (edge - fixed) * face.side));
    }
    return snapTo(wanted, candidates, around);
  };

  const size: Size = { w: along('x'), h: along('y') };
  if (base.type === 'circle') size.h = size.w = sides.x === 0 ? size.h : size.w;
  const shape = keptOnPlot(resized(base, size, sides), around.plot);
  const after = sizeOf(shape);
  return {
    shape,
    lines: base.type === 'rect' ? sideLines(shape, sides, near) : [],
    gaps: [],
    same: sameSize(before, after, alike),
  };
}

/** The lines that the sides which moved have come to stand on. */
function sideLines(shape: Shape, sides: Sides, near: ReturnType<typeof nearby>): Line[] {
  const box = bounds(shape);
  return [
    { x: sides.x, y: 0 },
    { x: 0, y: sides.y },
  ].flatMap((own) => {
    const face = own.x === 0 && own.y === 0 ? null : facing(shape, own);
    if (!face) return [];
    const at = face.side === 1 ? box[face.axis] + box[lengthOn[face.axis]] : box[face.axis];
    return linesAt(at, face.axis, box, near);
  });
}

/** The neighbour that a new size was taken from, whichever way round it lies. */
function sameSize(before: Size, after: Size, alike: { name: string; size: Size }[]): string | null {
  const isChanged = { w: before.w !== after.w, h: before.h !== after.h };
  if (!isChanged.w && !isChanged.h) return null;
  const isLike = ({ w, h }: Size) =>
    (!isChanged.w || after.w === w) && (!isChanged.h || after.h === h);
  return alike.find(({ size }) => isLike(size) || isLike({ w: size.h, h: size.w }))?.name ?? null;
}

// ── Polygons ─────────────────────────────────────────────────────────────────

const pointAt = (p: Vec): Bounds => ({ ...p, w: 0, h: 0 });

function edgeMoved(base: Polygon, edge: number, by: Vec, around: Around): Dragged | null {
  const out = outwardOf(base, edge);
  const own = inFrame(base, by);
  const pulled = own.x * out.x + own.y * out.y;
  const near = nearby(bounds(base), around.neighbours);
  const face = facing(base, out);
  if (!face) {
    const shape = withEdgeMoved(base, edge, snapTo(pulled, [0], around));
    return shape && { shape, lines: [], gaps: [], same: null };
  }
  const { axis, side } = face;
  const ends = (shape: Polygon) => {
    const points = outline(shape);
    return [points[edge], points[(edge + 1) % points.length]] as [Vec, Vec];
  };
  const home = ends(base)[0][axis];
  const at = snapTo(home + pulled * side, [home, ...edgesOn(near, axis)], around);
  const shape = withEdgeMoved(base, edge, (at - home) * side);
  if (!shape) return null;
  const [a, b] = ends(shape);
  const part: Bounds = {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  };
  return { shape, lines: linesAt(a[axis], axis, part, near), gaps: [], same: null };
}

function cornerMoved(
  base: Polygon,
  corner: number,
  by: Vec,
  around: Around,
  isFreed: boolean,
): Dragged | null {
  const points = outline(base);
  const home = points[corner] as Vec;
  const near = nearby(bounds(base), around.neighbours);
  // In line with the shape's own other corners as well, which makes it square again.
  const own = points.filter((_, i) => i !== corner);
  const place = (axis: Axis) =>
    snapTo(
      home[axis] + by[axis],
      [home[axis], ...own.map((p) => p[axis]), ...edgesOn(near, axis)],
      around,
    );
  const at = { x: place('x'), y: place('y') };
  const shape = withCornerMoved(
    base,
    corner,
    inFrame(base, { x: at.x - home.x, y: at.y - home.y }),
    isFreed,
  );
  if (!shape) return null;
  const now = outline(shape)[corner] as Vec;
  return {
    shape,
    lines: [...linesAt(now.x, 'x', pointAt(now), near), ...linesAt(now.y, 'y', pointAt(now), near)],
    gaps: [],
    same: null,
  };
}
