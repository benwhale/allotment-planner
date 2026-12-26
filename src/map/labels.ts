/**
 * Fits names inside their shapes. A name is on a plate that stays the same size on screen at any
 * zoom and never leaves its shape, and a bed's plate ends in a square with a drop that shows how
 * much water it has (docs/02-design.md §5.2).
 */
import {
  type Bounds,
  bounds,
  boundsOfPoints,
  contains,
  largestRectWhere,
  localBedShape,
  regionToWorld,
  rotatePoint,
  type Vec,
} from '../domain/geometry';
import type { Rect, Shape } from '../domain/types';
import { leanOf } from './outline';
import type { LabelNode, Moisture } from './types';

/** The height of a plate, and the side of the square at its end. */
export const PLATE_PX = 20;
/** The size of the name on it: `text-label`, in bold. */
export const NAME_PX = 14;
/** Room beside the name. */
export const PAD_PX = 5;
/** Between a plate and the boards of its bed. */
const GAP_PX = 2;
/** The plate's own outline, half of which lies outside it. */
const LINE_PX = 1;
/** From the middle of a tree down to its plate, which leaves the trunk in sight. */
const HANG_PX = 11;
/** A plate that hangs in the open takes no more than this share of the width around it. */
const HUNG_SHARE = 0.6;

/** The width in pixels of a name on a plate. */
export type MeasureText = (text: string) => number;

/** Good enough where there is no canvas to measure with. Errs on the wide side. */
export const roughWidth: MeasureText = (text) => text.length * NAME_PX * 0.62;

export interface PlacedLabel {
  /** Where the top left corner goes, in the space of the shape. */
  at: Vec;
  /** The label lies along the sides of its shape: never more than 45° from level. */
  leanDeg: number;
  /** The name, when there is room for one. `isUp` when it reads up the bed, beneath the square. */
  name: { text: string; widthPx: number; isUp: boolean } | null;
  moisture?: Moisture;
  /** The plate and the square together. */
  widthPx: number;
  heightPx: number;
}

const rooms = new WeakMap<Shape, Rect>();

/** The roomiest rectangle inside a shape, square to the shape's own sides. */
export function labelRoom(shape: Shape): Rect {
  if (shape.type === 'rect') return shape;
  const known = rooms.get(shape);
  if (known) return known;
  const local = localBedShape(shape);
  const box = bounds(local);
  // A coarse grid is enough for text.
  const cellCm = Math.max(5, Math.max(box.w, box.h) / 24);
  const inner = largestRectWhere(box, (p) => contains(local, p), { cellCm, minCm: cellCm });
  const room = regionToWorld(shape, inner ?? { type: 'rect', ...box }) as Rect;
  rooms.set(shape, room);
  return room;
}

type LabelText = Pick<
  LabelNode,
  'text' | 'short' | 'shortest' | 'moisture' | 'edgeCm' | 'isHung' | 'cornerPx'
>;

/**
 * Fits a label in the top left of a room, or returns null when it has nothing that fits. With
 * `isMarkOnly` that is the square for water, without the words.
 */
export function placeLabel(
  room: Rect,
  { text, short, shortest, moisture, edgeCm = 0, isHung, cornerPx }: LabelText,
  zoom: number,
  measure: MeasureText = roughWidth,
  isMarkOnly = false,
): PlacedLabel | null {
  const centre = { x: room.x + room.w / 2, y: room.y + room.h / 2 };
  const { leanDeg, isSideways } = leanOf(room);
  const [w, h] = isSideways ? [room.h * zoom, room.w * zoom] : [room.w * zoom, room.h * zoom];
  const squarePx = moisture ? PLATE_PX : 0;

  const placed = (
    left: number,
    top: number,
    name: PlacedLabel['name'],
    [widthPx, heightPx]: readonly [number, number],
  ): PlacedLabel => ({
    at: rotatePoint(
      { x: centre.x + (left - w / 2) / zoom, y: centre.y + (top - h / 2) / zoom },
      centre,
      leanDeg,
    ),
    leanDeg,
    name,
    ...(moisture && { moisture }),
    widthPx,
    heightPx,
  });

  if (isMarkOnly && !moisture) return null;
  if (isHung) {
    const nameWidth = measure(text) + PAD_PX * 2;
    if (nameWidth > w * HUNG_SHARE || HANG_PX + PLATE_PX > h / 2) return null;
    const name = { text, widthPx: nameWidth, isUp: false };
    return placed((w - nameWidth) / 2, h / 2 + HANG_PX, name, [nameWidth, PLATE_PX]);
  }

  // Clear of the boards. A bed that is too narrow for that has its plate over them, in the middle
  // and never past the edge.
  const inset = edgeCm * zoom + GAP_PX;
  const across = (side: number) =>
    PLATE_PX <= side - inset * 2
      ? inset
      : PLATE_PX <= side - LINE_PX * 2
        ? (side - PLATE_PX) / 2
        : null;
  /** `isOverBoards` for a name as long as the bed, which may then lie over the boards at its ends. */
  const attempt = (
    shown: string,
    widthPx: number,
    isUp: boolean,
    isOverBoards: boolean,
  ): PlacedLabel | null => {
    const long = widthPx + squarePx;
    const [along, aside] = isUp ? [h, w] : [w, h];
    const start = across(aside);
    const end = isOverBoards ? LINE_PX : inset;
    if (start === null || long > along - end * 2) return null;
    const from = isOverBoards ? (along - long) / 2 : inset;
    const name = { text: shown, widthPx, isUp };
    const [left, top, size] = isUp
      ? ([start, from, [PLATE_PX, long]] as const)
      : ([from, start, [long, PLATE_PX]] as const);
    const isTaken = cornerPx && left + size[0] > w - cornerPx.w && top + size[1] > h - cornerPx.h;
    return isTaken ? null : placed(left, top, name, size);
  };
  /** Across, or up a bed that is taller than it is wide. */
  const either = (shown: string, isOverBoards = false) => {
    const widthPx = measure(shown) + PAD_PX * 2;
    return (
      attempt(shown, widthPx, false, isOverBoards) ??
      (h > w ? attempt(shown, widthPx, true, isOverBoards) : null)
    );
  };
  const found = isMarkOnly
    ? null
    : (either(text) ??
      (short ? either(short) : null) ??
      (shortest ? either(shortest) : null) ??
      either(short ?? text, true));
  if (found || !moisture) return found;

  // The square alone: always whole, so in the middle of a bed that is smaller than it.
  const isInside = Math.min(w, h) >= PLATE_PX + inset * 2;
  return placed(
    isInside ? inset : (w - PLATE_PX) / 2,
    isInside ? inset : (h - PLATE_PX) / 2,
    null,
    [PLATE_PX, PLATE_PX],
  );
}

/** The corners of a placed label, in the same space as its `at`. */
export function labelCorners({ at, leanDeg, widthPx, heightPx }: PlacedLabel, zoom: number): Vec[] {
  const [w, h] = [widthPx / zoom, heightPx / zoom];
  return [at, { x: at.x + w, y: at.y }, { x: at.x + w, y: at.y + h }, { x: at.x, y: at.y + h }].map(
    (p) => rotatePoint(p, at, leanDeg),
  );
}

const overlaps = (a: Bounds, b: Bounds) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Whatever asks for water sooner goes on top. */
const urgency: readonly (Moisture | undefined)[] = [undefined, 'wet', 'fine', 'soon', 'today'];

/**
 * Lays labels out for one view of the map. Each label's place is remembered, so that dragging a
 * shape works out one label and not all of them. `toView` turns a room into the space the labels
 * are drawn in.
 */
export function createLabelLayout(
  zoom: number,
  toView: (room: Rect) => Rect = (room) => room,
  measure: MeasureText = roughWidth,
  hasNames = true,
): (nodes: readonly LabelNode[]) => { key: string; placed: PlacedLabel }[] {
  type Place = { placed: PlacedLabel; box: Bounds } | null;
  const known = new WeakMap<LabelNode, Place>();

  const placeOf = (node: LabelNode): Place => {
    const before = known.get(node);
    if (before !== undefined) return before;
    const room = toView(labelRoom(node.within));
    const placed = placeLabel(room, node, zoom, measure, node.isName && !hasNames);
    const place = placed && { placed, box: boundsOfPoints(labelCorners(placed, zoom)) };
    known.set(node, place);
    return place;
  };

  /**
   * The labels to draw, bottom one first. One that would cover an earlier label is left out, unless
   * it has a drop on it, which is there to be seen.
   */
  return (nodes) => {
    const taken: Bounds[] = [];
    const drawn: { key: string; placed: PlacedLabel }[] = [];
    const isCertain = (n: LabelNode) => n.moisture !== undefined;
    for (const node of [...nodes.filter(isCertain), ...nodes.filter((n) => !isCertain(n))]) {
      const place = placeOf(node);
      if (!place) continue;
      if (!isCertain(node) && taken.some((t) => overlaps(t, place.box))) continue;
      taken.push(place.box);
      drawn.push({ key: node.key, placed: place.placed });
    }
    const rank = ({ placed }: (typeof drawn)[number]) => urgency.indexOf(placed.moisture);
    return drawn.sort((a, b) => rank(a) - rank(b));
  };
}
