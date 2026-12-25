/** What the outline of a bed is called, and what becomes of it when it is called something else. */
import {
  type Bounds,
  boundsOfPoints,
  pivot,
  rotationOf,
  unrotatedBounds,
  type Vec,
} from '@/domain/geometry';
import type { Polygon, Rect, Shape } from '@/domain/types';
import type { MapTurn } from '@/map';
import { MIN_CM, type Size, toPlot, toSeen } from './shape';

/** With corners of its "own" a shape has as many as it needs, wherever they are. */
export type Form = 'rect' | 'ell' | 'round' | 'own';

/** A corner of the box round a shape: -1 the left or the top, 1 the right or the bottom. */
export interface Corner {
  x: -1 | 1;
  y: -1 | 1;
}

// ── L-shapes ─────────────────────────────────────────────────────────────────

/** An L is its box with a smaller one missing from a corner. */
export interface Ell {
  box: Bounds;
  cut: Size;
  missing: Corner;
}

/** The box and the missing corner of an L, before it is turned. Null when it is something else. */
export function ellOf({ points }: Polygon): Ell | null {
  if (points.length !== 6) return null;
  const at = points.map(([x, y]) => ({ x, y }));
  const isStraight = at.every((p, i) => {
    const next = at[(i + 1) % 6] as Vec;
    return (p.x === next.x) !== (p.y === next.y);
  });
  const box = boundsOfPoints(at);
  const [right, bottom] = [box.x + box.w, box.y + box.h];
  const inner = at.find((p) => p.x > box.x && p.x < right && p.y > box.y && p.y < bottom);
  if (!isStraight || !inner) return null;
  const isTaken = (x: number, y: number) => at.some((p) => p.x === x && p.y === y);
  for (const x of [-1, 1] as const) {
    for (const y of [-1, 1] as const) {
      const [cornerX, cornerY] = [x < 0 ? box.x : right, y < 0 ? box.y : bottom];
      if (isTaken(cornerX, cornerY)) continue;
      const cut = { w: Math.abs(inner.x - cornerX), h: Math.abs(inner.y - cornerY) };
      return { box, cut, missing: { x, y } };
    }
  }
  return null;
}

/** The corners of an L, clockwise from the top left one that it has. */
function ellPoints({ box, cut, missing }: Ell): Polygon['points'] {
  const ring: { corner: Corner; at: [number, number] }[] = [
    { corner: { x: -1, y: -1 }, at: [box.x, box.y] },
    { corner: { x: 1, y: -1 }, at: [box.x + box.w, box.y] },
    { corner: { x: 1, y: 1 }, at: [box.x + box.w, box.y + box.h] },
    { corner: { x: -1, y: 1 }, at: [box.x, box.y + box.h] },
  ];
  return ring.flatMap(({ corner, at: [x, y] }): [number, number][] => {
    if (corner.x !== missing.x || corner.y !== missing.y) return [[x, y]];
    const [innerX, innerY] = [x - missing.x * cut.w, y - missing.y * cut.h];
    // Round the missing corner, the way that the others are gone round.
    const along: [number, number] = [innerX, y];
    const down: [number, number] = [x, innerY];
    const inner: [number, number] = [innerX, innerY];
    return missing.x === missing.y ? [down, inner, along] : [along, inner, down];
  });
}

/** Turned to the nearest right angle, as somebody would say which corner is at the top left. */
export const quarterTurn = (shape: Shape, turn: MapTurn): MapTurn => {
  const quarters = Math.round((rotationOf(shape) + turn) / 90);
  return ((((quarters % 4) + 4) % 4) * 90) as MapTurn;
};

const cornerOf = ({ x, y }: Vec): Corner => ({ x: x < 0 ? -1 : 1, y: y < 0 ? -1 : 1 });

/** The corner that an L has none of, as it is seen. */
export const missingCorner = (shape: Shape, { missing }: Ell, turn: MapTurn): Corner =>
  cornerOf(toSeen(missing, quarterTurn(shape, turn)));

/** The same L with another corner missing, which is told as it is seen. */
export function withMissing(polygon: Polygon, ell: Ell, seen: Corner, turn: MapTurn): Polygon {
  const missing = cornerOf(toPlot(seen, quarterTurn(polygon, turn)));
  return { ...polygon, points: ellPoints({ ...ell, missing }) };
}

// ── Forms ────────────────────────────────────────────────────────────────────

export function formOf(shape: Shape): Form {
  if (shape.type === 'circle') return 'round';
  if (shape.type === 'rect') return 'rect';
  return ellOf(shape) ? 'ell' : 'own';
}

/** On the grid, but never so much that an arm of an L would be too thin to walk round. */
const halfOf = (size: number) => {
  const half = Math.round(size / 20) * 10;
  return Math.min(Math.max(half, MIN_CM), Math.max(size - MIN_CM, 1));
};

/** A circle becomes one with eight corners, two of them on each side. */
const OCTAGON = [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5];

/** The same shape as another form, in the same place, as large as the box round it allows. */
export function asForm(shape: Shape, form: Form, turn: MapTurn): Shape {
  if (formOf(shape) === form) return shape;
  const box = unrotatedBounds(shape);
  const rotationDeg = rotationOf(shape);
  const turned = rotationDeg ? { rotationDeg } : {};
  const rect: Rect = { type: 'rect', ...box, ...turned };
  switch (form) {
    case 'rect':
      return rect;
    case 'round': {
      const { x, y } = pivot(shape);
      const r = Math.max(MIN_CM / 2, Math.round(Math.min(box.w, box.h) / 2));
      return { type: 'circle', cx: Math.round(x), cy: Math.round(y), r };
    }
    case 'ell': {
      const cut = { w: halfOf(box.w), h: halfOf(box.h) };
      const missing = cornerOf(toPlot({ x: 1, y: 1 }, quarterTurn(rect, turn)));
      return { type: 'polygon', points: ellPoints({ box, cut, missing }), ...turned };
    }
    case 'own':
      return { type: 'polygon', points: cornersOf(shape), ...turned };
  }
}

function cornersOf(shape: Shape): Polygon['points'] {
  if (shape.type === 'polygon') return shape.points;
  if (shape.type === 'circle') {
    const { cx, cy, r } = shape;
    return OCTAGON.map((deg) => {
      const angle = (deg * Math.PI) / 180;
      return [cx + Math.round(r * Math.cos(angle)), cy + Math.round(r * Math.sin(angle))];
    });
  }
  const { x, y, w, h } = shape;
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}
