/**
 * Where the marks of a picture of a plan stand in a bed: a tile for each crop, a sign for how well
 * the bed suits the crop in hand, and the bed's name. They keep their size on the screen while the
 * beds shrink, so with the whole plot in view there is only just room for them.
 */
import {
  bounds,
  centroid,
  localBedShape,
  rotationOf,
  toWorld,
  unrotatedBounds,
  type Vec,
} from '../domain/geometry';
import type { Bed, Planting, Rect, Shape } from '../domain/types';
import { labelRoom, type MeasureText, placeLabel } from './labels';
import type { LabelNode, MapTurn } from './types';

/** How the map is seen. */
export interface SeenAs {
  /** Pixels to the centimetre. */
  zoom: number;
  turn: MapTurn;
  /** How wide a name is, as the map measures it. */
  measure?: MeasureText;
}

/** A larger mark says no more, and a smaller one is hard to read. */
const LARGEST_PX = 30;
const SMALL_PX = 18;
/** Crops that share a small bed are still told apart at this size. */
const SMALLEST_PX = 14;
/** How much of the width of its bed a tile takes. */
const TILE_SHARE = 0.72;
/** Between two marks, and between a mark and the end of its bed. */
const GAP_PX = 2;

export interface BedMarks {
  /** What is left of the bed's name once its marks have their room. */
  name: string | null;
  /** The side of every mark in this bed. */
  px: number;
  /** The middle of each crop's tile on the plot. Empty when only the sign has room. */
  tiles: readonly (Vec & { id: string })[];
  sign: Vec | null;
}

/** Which marks a bed has, with how much of its name there is room for. */
export function marksIn(
  bed: Pick<Bed, 'shape'>,
  label: Pick<LabelNode, 'text' | 'short' | 'edgeCm'>,
  crops: readonly Pick<Planting, 'id' | 'region'>[],
  { hasSign, ...view }: SeenAs & { hasSign: boolean },
): BedMarks {
  const seen = asSeen(bed.shape, view);
  const { length, breadth, isTall } = seen;
  const wanted = crops
    .map(({ id, region }) => {
      const ground = region ?? localBedShape(bed.shape);
      const { x, y, w, h } = bounds(ground);
      const [middle, a, b] = [centroid(ground), { x, y }, { x: x + w, y: y + h }].map((at) => {
        const px = seen.fromBed(at);
        return isTall ? { along: px.y, across: px.x } : { along: px.x, across: px.y };
      }) as [Along, Along, Along];
      const [from, to] = [Math.min(a.along, b.along), Math.max(a.along, b.along)];
      return { id, ...middle, from, to };
    })
    .sort((a, b) => a.along - b.along);
  const wide = Math.round(Math.min(LARGEST_PX, Math.max(SMALL_PX, breadth * TILE_SHARE)));
  const at = (along: number, across: number) =>
    seen.toPlot(isTall ? { x: across, y: along } : { x: along, y: across });

  const set = (name: string | null, from: number, smallest: number): Placed | null => {
    const span: Span = { from, to: length - GAP_PX };
    const count = wanted.length + (hasSign ? 1 : 0);
    const px = Math.min(wide, Math.floor((span.to - from + GAP_PX) / count) - GAP_PX);
    if (px < smallest) return null;
    const middles = wanted.map(({ along }) => along);
    const gap = hasSign ? widestGap(middles, px, span) : null;
    const all = [...middles, ...(gap === null ? [] : [gap])].sort((a, b) => a - b);
    const spread = spreadOut(all, px, span);
    const n = gap === null ? -1 : all.indexOf(gap);
    const sign = spread[n];
    const places = spread.filter((_, i) => i !== n);
    return {
      name,
      px,
      tiles: wanted.map(({ id, across }, i) => ({ id, ...at(places[i] ?? 0, across) })),
      sign: sign === undefined ? null : at(sign, breadth / 2),
      isOnGround: wanted.every(({ from: start, to }, i) => isWithin(places[i] ?? 0, start, to)),
    };
  };

  const named = [label.text, label.short].flatMap((name) => {
    const plate = name && seen.plate(name, label.edgeCm);
    // A plate that a tile fits beside takes nothing from it.
    const isBeside = plate && plate.across + GAP_PX <= (breadth - wide) / 2;
    const marks = plate && set(name, isBeside ? GAP_PX : plate.along + GAP_PX, SMALL_PX);
    return marks ? [marks] : [];
  });
  // Rather a shorter name than a crop at the end of the bed where it does not grow.
  const marks =
    named.find(({ isOnGround }) => isOnGround) ??
    named[0] ??
    set(null, GAP_PX, hasSign ? SMALL_PX : SMALLEST_PX);
  if (marks) return marks;
  if (hasSign) return { name: null, px: wide, tiles: [], sign: at(length / 2, breadth / 2) };
  const tiles = wanted.map(({ id, along, across }) => ({ id, ...at(along, across) }));
  return { name: null, px: SMALLEST_PX, tiles, sign: null };
}

/** A place in a bed, in pixels along its longer side and across it. */
interface Along {
  along: number;
  across: number;
}

interface Placed extends BedMarks {
  /** Every tile has its middle on the ground of its crop. */
  isOnGround: boolean;
}

const isWithin = (at: number, from: number, to: number) => at >= from && at <= to;

/** A stretch of a bed, along its longer side. */
interface Span {
  from: number;
  to: number;
}

/** Puts marks as near to where they want to be as the others allow. There is room for all. */
function spreadOut(middles: readonly number[], px: number, { from, to }: Span): number[] {
  const step = px + GAP_PX;
  const spread: number[] = [];
  for (const middle of middles) {
    spread.push(Math.max(middle, (spread.at(-1) ?? from - px / 2 - GAP_PX) + step));
  }
  let end = to - px / 2;
  return spread
    .reverse()
    .map((middle) => {
      const place = Math.min(middle, end);
      end = place - step;
      return place;
    })
    .reverse();
}

/** The middle of the longest stretch without a mark. */
function widestGap(middles: readonly number[], px: number, { from, to }: Span): number {
  const ends = [from, ...middles.flatMap((middle) => [middle - px / 2, middle + px / 2]), to];
  let widest = { size: Number.NEGATIVE_INFINITY, middle: (from + to) / 2 };
  for (let i = 0; i < ends.length; i += 2) {
    const [start = 0, end = 0] = [ends[i], ends[i + 1]];
    if (end - start > widest.size) widest = { size: end - start, middle: (start + end) / 2 };
  }
  return widest.middle;
}

/**
 * A bed as it lies on the screen, in pixels from the corner that is seen at the top left. One that
 * leans is taken for upright, because its marks and its name follow its sides.
 */
function asSeen(shape: Shape, { zoom, turn, measure }: SeenAs) {
  const { w, h } = unrotatedBounds(shape);
  const quarters = (Math.round((rotationOf(shape) + turn) / 90) + 8) % 4;
  const [across, down] = quarters % 2 === 0 ? [w * zoom, h * zoom] : [h * zoom, w * zoom];
  const isTall = down >= across;
  const fromBed = ({ x, y }: Vec): Vec => {
    const seen = [
      { x, y },
      { x: h - y, y: x },
      { x: w - x, y: h - y },
      { x: y, y: w - x },
    ][quarters] as Vec;
    return { x: seen.x * zoom, y: seen.y * zoom };
  };
  const toPlot = (seen: Vec): Vec => {
    const [x, y] = [seen.x / zoom, seen.y / zoom];
    const local = [
      { x, y },
      { x: y, y: h - x },
      { x: w - x, y: h - y },
      { x: w - y, y: x },
    ][quarters] as Vec;
    return toWorld(shape, local);
  };
  return {
    isTall,
    length: Math.max(across, down),
    breadth: Math.min(across, down),
    fromBed,
    toPlot,
    /** How far the plate with a name reaches along the bed and across it, or null if none fits. */
    plate(text: string, edgeCm = 0): { along: number; across: number } | null {
      const room = labelRoom(localBedShape(shape));
      const [a, b] = [
        fromBed({ x: room.x, y: room.y }),
        fromBed({ x: room.x + room.w, y: room.y + room.h }),
      ];
      const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
      const seen: Rect = { type: 'rect', x, y, w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
      const placed = placeLabel(seen, { text, edgeCm: edgeCm * zoom }, 1, measure);
      if (!placed) return null;
      const [right, bottom] = [placed.at.x + placed.widthPx, placed.at.y + placed.heightPx];
      return isTall ? { along: bottom, across: right } : { along: right, across: bottom };
    },
  };
}

/** Whether a name fits on its plate inside a shape, as the map would draw it there. */
export const fitsIn = (shape: Shape, name: string, view: SeenAs): boolean =>
  Boolean(asSeen(shape, view).plate(name));
