/** What a finger can take hold of on the thing that is selected, and which of it a touch means. */
import {
  bounds,
  boundsOfPoints,
  contains,
  pivot,
  rotatePoint,
  rotationOf,
  unrotatedBounds,
  type Vec,
} from '@/domain/geometry';
import type { Polygon, Shape } from '@/domain/types';
import type { MapTurn } from '@/map';
import { edgeOf, type Sides, type Size, sizeOf } from './shape';

/** `at` is in world centimetres. */
export type Handle = { at: Vec } & (
  | { type: 'size'; sides: Sides }
  /** One side of a polygon, between a corner and the next. */
  | { type: 'edge'; edge: number }
  | { type: 'corner'; corner: number }
  /** `from` is where its stem leaves the shape. */
  | { type: 'turn'; from: Vec }
);

export type Grip = Handle | { type: 'move' };

/** How large the shape is on the screen, and which way up. */
export interface View {
  /** Pixels per centimetre. */
  zoom: number;
  turn: MapTurn;
}

/** A finger needs 48 pixels, so a handle reaches half of that to every side. */
const REACH_PX = 24;
/** Outside the shape there is nothing else to take hold of, so a near miss counts. */
const OUTER_REACH_PX = 32;
/** The handles of a small thing stand this far apart, which leaves room to take the thing itself. */
const APART_PX = 96;
/** Room for a handle at both ends of a side and one in its middle. */
const LONG_PX = 120;
/** Closer than this, too little of what is around a small thing can be seen. */
const CLOSEST = 1.6;
/** How far outside the shape the turn handle stands. */
export const TURN_PX = 52;
/** The width of the largest handle, which is that one. */
export const HANDLE_PX = 34;

const across: readonly Sides[] = [
  { x: -1, y: 0 },
  { x: 1, y: 0 },
];
const down: readonly Sides[] = [
  { x: 0, y: -1 },
  { x: 0, y: 1 },
];
const corners: readonly Sides[] = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 1 },
  { x: -1, y: 1 },
];

/** How much further out than the shape itself its handles stand, along each of its own axes. */
export function spreadOf(shape: Shape, zoom: number): Vec {
  const { w, h } = unrotatedBounds(shape);
  const spread = (size: number) => Math.max(1, APART_PX / (size * zoom));
  return { x: spread(w), y: spread(h) };
}

/**
 * How close the map should be, in pixels per centimetre, for the handles to stand on the corners of
 * a thing and not beside them.
 */
export function workingZoom(shape: Shape): number {
  const { w, h } = unrotatedBounds(shape);
  return Math.min(CLOSEST, APART_PX / Math.min(w, h));
}

/** What has to be in view to work on a shape: all of it, and all of its handles. */
export function withHandles(shape: Shape, view: View): Shape {
  const { x, y, w, h } = bounds(shape);
  const handles = handlesOf(shape, view).map(({ at }) => at);
  const box = boundsOfPoints([{ x, y }, { x: x + w, y: y + h }, ...handles]);
  const half = HANDLE_PX / 2 / view.zoom;
  return {
    type: 'rect',
    x: box.x - half,
    y: box.y - half,
    w: box.w + half * 2,
    h: box.h + half * 2,
  };
}

/** So far off that only the handles take room, which are as far apart as from anywhere else. */
const FAR_OFF = 0.001;

/**
 * What the map has to show for work on a shape, with this many pixels clear of the sheet: the
 * handles as well, if there is room for them. Above a sheet on a small phone there may be none,
 * however far off the map goes, and then the shape has to do.
 */
export function inReach(shape: Shape, view: View, clear: Size): Shape {
  const { w, h } = sizeOf(withHandles(shape, { ...view, zoom: FAR_OFF }));
  const isOnItsSide = view.turn === 90 || view.turn === 270;
  const [across, down] = isOnItsSide ? [h, w] : [w, h];
  const hasRoom = across * FAR_OFF <= clear.w && down * FAR_OFF <= clear.h;
  return hasRoom ? withHandles(shape, view) : shape;
}

export function handlesOf(shape: Shape, { zoom, turn }: View): Handle[] {
  const box = unrotatedBounds(shape);
  const middle = pivot(shape);
  const spread = spreadOf(shape, zoom);
  const half = { x: (box.w / 2) * spread.x, y: (box.h / 2) * spread.y };
  /** A point from its place beside the middle, before the turn. */
  const at = (x: number, y: number) =>
    rotatePoint({ x: middle.x + x, y: middle.y + y }, middle, rotationOf(shape));
  const sized = (sides: Sides): Handle => ({
    type: 'size',
    sides,
    at: at(sides.x * half.x, sides.y * half.y),
  });

  if (shape.type === 'circle') return [...across, ...down].map(sized);

  const turnHandle = (): Handle => {
    const out = upwards(shape, turn);
    const from = { x: out.x * half.x, y: out.y * half.y };
    const px = TURN_PX / zoom;
    return {
      type: 'turn',
      from: at(from.x, from.y),
      at: at(from.x + out.x * px, from.y + out.y * px),
    };
  };
  if (shape.type === 'rect') {
    return [
      ...corners.map(sized),
      ...(half.y * 2 * zoom >= LONG_PX ? across.map(sized) : []),
      ...(half.x * 2 * zoom >= LONG_PX ? down.map(sized) : []),
      turnHandle(),
    ];
  }
  return [
    ...shape.points.map(
      ([x, y], corner): Handle => ({
        type: 'corner',
        corner,
        at: at((x - middle.x) * spread.x, (y - middle.y) * spread.y),
      }),
    ),
    ...edgesOf(shape, zoom)
      .filter(({ px }) => px >= LONG_PX)
      .map(({ edge, at }): Handle => ({ type: 'edge', edge, at })),
    turnHandle(),
  ];
}

/** The middle of every side of a polygon, as far out as its handles, and its length on the screen. */
export function edgesOf(shape: Polygon, zoom: number): { edge: number; at: Vec; px: number }[] {
  const middle = pivot(shape);
  const spread = spreadOf(shape, zoom);
  const out = ({ x, y }: Vec) => {
    const at = { x: middle.x + (x - middle.x) * spread.x, y: middle.y + (y - middle.y) * spread.y };
    return rotatePoint(at, middle, rotationOf(shape));
  };
  return shape.points.map((_, edge) => {
    const [a, b] = edgeOf(shape, edge).map(out) as [Vec, Vec];
    return {
      edge,
      at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      px: Math.hypot(b.x - a.x, b.y - a.y) * zoom,
    };
  });
}

/** The side of the shape that is seen at the top, as a direction of its own. */
function upwards(shape: Shape, turn: MapTurn): Vec {
  const sides: Vec[] = [
    { x: 0, y: -1 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
  ];
  const height = (own: Vec) => rotatePoint(own, { x: 0, y: 0 }, rotationOf(shape) + turn).y;
  // A little in favour of the first, so that rounding does not decide between two.
  return sides.reduce((best, side) => (height(side) < height(best) - 1e-6 ? side : best));
}

/** What a finger at a point on the plot takes hold of. */
export function gripAt(shape: Shape, point: Vec, view: View): Grip | null {
  const px = (to: Vec) => Math.hypot(to.x - point.x, to.y - point.y) * view.zoom;
  const isInside = contains(shape, point);
  const reach = isInside ? REACH_PX : OUTER_REACH_PX;
  let nearest: Handle | null = null;
  for (const handle of handlesOf(shape, view)) {
    if (px(handle.at) <= reach && (!nearest || px(handle.at) < px(nearest.at))) nearest = handle;
  }
  if (nearest) return nearest;
  if (isInside) return { type: 'move' };
  // Something small can be taken from beside it.
  const box = bounds(shape);
  const beside = (from: number, size: number, at: number) =>
    Math.abs(at - (from + size / 2)) * view.zoom <= REACH_PX;
  return beside(box.x, box.w, point.x) && beside(box.y, box.h, point.y) ? { type: 'move' } : null;
}

/** The cursor of a mouse over a handle that moves these sides, for a shape at some angle. */
export function cursorOf(sides: Sides, deg: number): string {
  const angle = (Math.atan2(sides.y, sides.x) * 180) / Math.PI + deg;
  const eighth = (((Math.round(angle / 45) % 4) + 4) % 4) as 0 | 1 | 2 | 3;
  return (['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'] as const)[eighth];
}
