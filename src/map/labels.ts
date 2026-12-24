/**
 * Fits a bed's name inside the bed. A label is at least 13 px, is never allowed outside its own
 * shape, and is left out when there is no room (docs/02-design.md §3.1).
 */
import {
  type Bounds,
  bounds,
  contains,
  largestRectWhere,
  localBedShape,
  regionToWorld,
  rotationOf,
  type Vec,
} from '../domain/geometry';
import type { Rect, Shape } from '../domain/types';
import type { LabelNode } from './types';

export const LABEL_PX = 13;
/** Labels grow this much as the map is brought close, all by the same amount. */
const GROWTH_PX = 4;
const GROWN_FROM_ZOOM = 0.3;
const GROWN_AT_ZOOM = 1.2;
const LINE = 1.2;
/** Clear space between a label and the edge of its shape. */
const PAD_PX = 4;

/** Width in pixels of a line of text at a font size. */
export type MeasureText = (text: string, px: number, weight: 600 | 500) => number;

/** Good enough where there is no canvas to measure with. Errs on the wide side. */
export const roughWidth: MeasureText = (text, px) => text.length * px * 0.6;

export interface PlacedLabel {
  /** Middle of the block of text, in the shape's space. */
  at: Vec;
  /** Reading direction: never upside down. */
  turnDeg: number;
  lines: { text: string; px: number; weight: 600 | 500; dy: number }[];
  /** Size of the block on screen before turning. */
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

const wrap = (text: string): string[] | null => {
  const words = text.split(' ');
  if (words.length < 2) return null;
  let best: string[] | null = null;
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const longest = (lines: string[]) => Math.max(...lines.map((l) => l.length));
    if (!best || longest(pair) < longest(best)) best = pair;
  }
  return best;
};

/** Turns -90 up to, but not including, 90 so that text is never upside down. */
function readable(deg: number): number {
  const half = ((deg % 180) + 180) % 180;
  return half >= 90 ? half - 180 : half;
}

type LabelText = Pick<LabelNode, 'text' | 'short' | 'detail'>;

/**
 * Tries, in order: one line across, two lines across, then the same along the room's length, and
 * then the short form. `detail` is added underneath when it fits too.
 */
export function placeLabel(
  room: Rect,
  { text, short, detail }: LabelText,
  zoom: number,
  measure: MeasureText = roughWidth,
): PlacedLabel | null {
  const at = { x: room.x + room.w / 2, y: room.y + room.h / 2 };
  const turn = rotationOf(room);
  const w = room.w * zoom - PAD_PX * 2;
  const h = room.h * zoom - PAD_PX * 2;
  const wrapped = wrap(text);

  const attempt = (px: number, names: string[], width: number, height: number, turnDeg: number) => {
    const longest = Math.max(...names.map((n) => measure(n, px, 600)));
    const used = names.length * px * LINE;
    if (longest > width || used > height) return null;
    const lines: PlacedLabel['lines'] = names.map((n) => ({ text: n, px, weight: 600, dy: 0 }));
    const isRoomForDetail =
      detail !== undefined &&
      used + LABEL_PX * LINE <= height &&
      measure(detail, LABEL_PX, 500) <= width;
    if (isRoomForDetail) lines.push({ text: detail, px: LABEL_PX, weight: 500, dy: 0 });
    const heightPx = lines.reduce((sum, l) => sum + l.px * LINE, 0);
    let y = -heightPx / 2;
    for (const line of lines) {
      line.dy = y + line.px * LINE * 0.5;
      y += line.px * LINE;
    }
    const widthPx = Math.max(...lines.map((l) => measure(l.text, l.px, l.weight)));
    return { at, turnDeg: readable(turnDeg), lines, widthPx, heightPx };
  };

  const growth = (zoom - GROWN_FROM_ZOOM) / (GROWN_AT_ZOOM - GROWN_FROM_ZOOM);
  const largest = LABEL_PX + GROWTH_PX * Math.min(1, Math.max(0, growth));
  for (const px of [largest, LABEL_PX]) {
    const placed =
      attempt(px, [text], w, h, turn) ??
      (wrapped && attempt(px, wrapped, w, h, turn)) ??
      attempt(px, [text], h, w, turn - 90) ??
      (wrapped && attempt(px, wrapped, h, w, turn - 90));
    if (placed) return placed;
  }

  // A letter or a number may sit closer to the edges, and is never turned on its side.
  if (!short) return null;
  const widthPx = measure(short, LABEL_PX, 600);
  if (widthPx + 4 > room.w * zoom || LABEL_PX + 2 > room.h * zoom) return null;
  const lines: PlacedLabel['lines'] = [{ text: short, px: LABEL_PX, weight: 600, dy: 0 }];
  return { at, turnDeg: readable(turn), lines, widthPx, heightPx: LABEL_PX };
}

/** The upright box that a placed label covers, in the same space as its `at`. */
function coveredBox({ at, turnDeg, widthPx, heightPx }: PlacedLabel, zoom: number): Bounds {
  const rad = (turnDeg * Math.PI) / 180;
  const [cos, sin] = [Math.abs(Math.cos(rad)), Math.abs(Math.sin(rad))];
  const w = (widthPx * cos + heightPx * sin) / zoom;
  const h = (widthPx * sin + heightPx * cos) / zoom;
  return { x: at.x - w / 2, y: at.y - h / 2, w, h };
}

const overlaps = (a: Bounds, b: Bounds) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Lays labels out for one view of the map. Each label's place is remembered, so that dragging a
 * shape works out one label and not all of them. `toView` turns a room into the space the labels
 * are drawn in.
 */
export function createLabelLayout(
  zoom: number,
  toView: (room: Rect) => Rect = (room) => room,
  measure: MeasureText = roughWidth,
): (nodes: readonly LabelNode[]) => { key: string; placed: PlacedLabel }[] {
  type Place = { placed: PlacedLabel; box: Bounds } | null;
  const known = new WeakMap<LabelNode, Place>();

  const placeOf = (node: LabelNode): Place => {
    const before = known.get(node);
    if (before !== undefined) return before;
    const placed = placeLabel(toView(labelRoom(node.within)), node, zoom, measure);
    const place = placed && { placed, box: coveredBox(placed, zoom) };
    known.set(node, place);
    return place;
  };

  /** Every label that fits, in order: one that would cover an earlier label is left out. */
  return (nodes) => {
    const taken: Bounds[] = [];
    return nodes.flatMap((node) => {
      const place = placeOf(node);
      if (!place || taken.some((t) => overlaps(t, place.box))) return [];
      taken.push(place.box);
      return [{ key: node.key, placed: place.placed }];
    });
  };
}
