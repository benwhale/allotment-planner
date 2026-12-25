/** Where each plant goes: true positions in a region, for drawing, counting and buying seed. */
import {
  type Bounds,
  bounds,
  largestRectWhere,
  outline,
  rotatePoint,
  rotationOf,
  type Vec,
} from '../geometry';
import type { Crop, Planting, Rect, Shape } from '../types';

export type Layout = Planting['layout'];
/** A crop's own spacing, or a planting's override. */
export type Spacing = Crop['spacing'];

export interface FitOptions {
  /** 0 = rows run along the bed's own x axis; turns clockwise. Default: along the longer side. */
  rowDirectionDeg?: number | undefined;
  /** Plant only this many stations' worth, filling whole rows first. */
  plantCount?: number | undefined;
}

export interface PlantPosition extends Vec {
  row: number;
}

export interface Fit {
  /** Where plants, or clumps of them, go: in the same coordinates as the region. */
  positions: PlantPosition[];
  /** Plants in all: positions times plants per station. */
  count: number;
  /** The most plants that fit at this spacing. */
  capacity: number;
  rows: number;
  /** How the plants are set out. `scatter` is broadcast seed, which has no positions. */
  pattern: 'rows' | 'square' | 'staggered' | 'single' | 'scatter';
  inRowCm: number;
  betweenRowCm: number;
  rowDirectionDeg: number;
  /** The region is smaller than the space one plant needs. */
  tight: boolean;
}

/** Equal spacing each way for block planting: half way between the two row spacings. */
export function blockSpacing({ inRowCm, betweenRowCm, blockCm }: Spacing): number {
  return blockCm ?? (inRowCm + betweenRowCm) / 2;
}

/** The spacing in force for a planting: its own where it has one, otherwise the crop's. */
export function spacingOf(
  crop: Pick<Crop, 'spacing'>,
  planting: Pick<Planting, 'spacing'>,
): Spacing {
  const { perStation } = crop.spacing;
  if (!planting.spacing) return crop.spacing;
  return { ...planting.spacing, ...(perStation === undefined ? {} : { perStation }) };
}

/**
 * Sets out plants so that each has its whole space inside the region: half a spacing from every
 * edge, as rows of `floor(length / spacing)`. A region too small for one plant still takes one.
 */
export function fitPlants(
  region: Shape,
  spacing: Spacing,
  layout: Layout,
  options: FitOptions = {},
): Fit {
  const direction = options.rowDirectionDeg ?? longSideDeg(region);
  const perStation = spacing.perStation ?? 1;
  const upright = turned(region, direction);
  const box = boxOf(upright);
  const base = { rowDirectionDeg: direction, tight: false };

  if (layout === 'single') {
    return {
      ...base,
      positions: [{ ...rotatePoint(innerPoint(upright, box), ORIGIN, direction), row: 0 }],
      count: perStation,
      capacity: perStation,
      rows: 1,
      pattern: 'single',
      inRowCm: spacing.inRowCm,
      betweenRowCm: spacing.betweenRowCm,
    };
  }
  if (layout === 'broadcast') {
    const size = shoelace(upright);
    const capacity = Math.max(1, Math.round(size / (spacing.inRowCm * spacing.betweenRowCm)));
    return {
      ...base,
      positions: [],
      count: options.plantCount ?? capacity,
      capacity,
      rows: 0,
      pattern: 'scatter',
      inRowCm: spacing.inRowCm,
      betweenRowCm: spacing.betweenRowCm,
    };
  }

  let pattern: 'rows' | 'square' | 'staggered' = 'rows';
  let grid = bestGrid(upright, box, spacing.inRowCm, spacing.betweenRowCm, 0);
  let [inRowCm, betweenRowCm] = [spacing.inRowCm, spacing.betweenRowCm];
  if (layout === 'block') {
    const s = blockSpacing(spacing);
    // Offset rows keep the same distance between plants with the rows closer together.
    const close = s * (Math.sqrt(3) / 2);
    const square = bestGrid(upright, box, s, s, 0);
    const offset = bestGrid(upright, box, s, close, s / 2);
    const isDenser = offset.length > square.length;
    grid = isDenser ? offset : square;
    pattern = isDenser ? 'staggered' : 'square';
    [inRowCm, betweenRowCm] = [s, isDenser ? close : s];
  }

  const tight = grid.length === 0;
  if (tight) grid = [{ ...innerPoint(upright, box), row: 0 }];
  const capacity = grid.length * perStation;
  const wanted =
    options.plantCount === undefined
      ? grid.length
      : Math.min(grid.length, Math.ceil(options.plantCount / perStation));
  const used = grid.slice(0, wanted);
  return {
    ...base,
    tight,
    positions: used.map(({ x, y, row }) => ({ ...rotatePoint({ x, y }, ORIGIN, direction), row })),
    count: options.plantCount ?? capacity,
    capacity,
    rows: new Set(used.map((p) => p.row)).size,
    pattern,
    inRowCm,
    betweenRowCm,
  };
}

const ORIGIN: Vec = { x: 0, y: 0 };

/** Sweetcorn is pollinated by the wind, so it goes in a block. Green manures are scattered. */
export function usualLayout({ category, glyph }: Pick<Crop, 'category' | 'glyph'>): Layout {
  if (category === 'green-manure') return 'broadcast';
  return glyph === 'sweetcorn' ? 'block' : 'rows';
}

/** The way the longer side of a region runs, from 0 up to 180. */
export function longSideDeg(region: Shape): number {
  const deg = rotationOf(region);
  const level = turned(region, deg);
  const box = boxOf(level);
  return (((box.h > box.w ? deg + 90 : deg) % 180) + 180) % 180;
}

/** The region's outline turned back so that its rows lie level. */
function turned(region: Shape, directionDeg: number): Vec[] {
  return outline(region).map((p) => rotatePoint(p, ORIGIN, -directionDeg));
}

function boxOf(points: Vec[]): Bounds {
  return bounds({ type: 'polygon', points: points.map((p): [number, number] => [p.x, p.y]) });
}

function shoelace(points: Vec[]): number {
  const twice = points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length] as Vec;
    return sum + p.x * q.y - q.x * p.y;
  }, 0);
  return Math.abs(twice) / 2;
}

type Span = [from: number, to: number];

/** Where a level line crosses the inside of an outline. */
function spansAt(points: Vec[], y: number): Span[] {
  const xs: number[] = [];
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length] as Vec;
    if (a.y > y !== b.y > y) xs.push(a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y));
  }
  xs.sort((a, b) => a - b);
  const spans: Span[] = [];
  for (let i = 0; i + 1 < xs.length; i += 2) spans.push([xs[i] as number, xs[i + 1] as number]);
  return spans;
}

const overlap = (a: Span[], b: Span[]): Span[] =>
  a.flatMap(([f, t]) =>
    b.flatMap(([g, u]): Span[] => {
      const span: Span = [Math.max(f, g), Math.min(t, u)];
      return span[1] > span[0] ? [span] : [];
    }),
  );

const HAIR = 1e-3;
/** Nobody plants to the centimetre, so a region this much too small still counts as big enough. */
const GIVE_CM = 1;

/** How many plants one row takes. Turning a bed leaves tiny errors that must not cost one. */
const plantsAlong = (from: number, to: number, along: number): number =>
  Math.floor((to - from + GIVE_CM + HAIR) / along);

/** The stretches along which a whole strip of ground lies inside the outline. */
function clearSpans(points: Vec[], top: number, bottom: number): Span[] {
  // The width of a strip only changes at its edges and where the outline has a corner.
  const corners = points
    .map((p) => p.y)
    .filter((y) => y > top + HAIR && y < bottom - HAIR)
    .flatMap((y) => [y - HAIR, y + HAIR]);
  return [top + HAIR, bottom - HAIR, ...corners]
    .map((y) => spansAt(points, y))
    .reduce((a, b) => overlap(a, b));
}

/**
 * Tries a few places for the first row and keeps the one that fits most plants. A bed that is not a
 * rectangle never holds fewer than the largest rectangle inside it does: that is how a bed too
 * narrow at one end for a full row still gets one down its middle.
 */
function bestGrid(
  points: Vec[],
  box: Bounds,
  along: number,
  across: number,
  stagger: number,
): PlantPosition[] {
  const grid = gridIn(points, box, along, across, stagger);
  if (isRectangle(points, box)) return grid;
  const inside = largestRectIn(points, box);
  if (!inside) return grid;
  const plain = gridIn(outline(inside), inside, along, across, stagger);
  return plain.length > grid.length ? plain : grid;
}

/** Looks each level up once, because the search asks about thousands of points. */
function largestRectIn(points: Vec[], box: Bounds): Rect | null {
  const levels = new Map<number, Span[]>();
  return largestRectWhere(box, ({ x, y }) => {
    let spans = levels.get(y);
    if (!spans) {
      spans = spansAt(points, y);
      levels.set(y, spans);
    }
    return spans.some(([from, to]) => x >= from && x <= to);
  });
}

const isRectangle = (points: Vec[], box: Bounds) => shoelace(points) >= box.w * box.h * 0.999;

function gridIn(
  points: Vec[],
  box: Bounds,
  along: number,
  across: number,
  stagger: number,
): PlantPosition[] {
  // Staggered rows stand closer than a plant is wide, so the outer ones keep the full half width.
  const reach = (stagger > 0 ? along : across) / 2 - GIVE_CM / 2;
  const count = Math.floor((box.h - 2 * reach + HAIR) / across) + 1;
  const slack = box.h - 2 * reach - Math.max(0, count - 1) * across;
  if (box.h + HAIR < 2 * reach)
    return isRectangle(points, box) ? singleRow(points, box, along) : [];
  // Centred first, so that an even bed gets even margins.
  const starts = [0.5, 0, 1, 0.25, 0.75].map((share) => box.y + reach + slack * share);
  if (!isRectangle(points, box)) {
    // Where the outline tapers, the best rows can start anywhere. Try one in the very middle too.
    const middle = box.y + box.h / 2;
    const top = box.y + reach;
    const intoMiddle = (middle - top) % across;
    starts.push(top + intoMiddle);
    for (let i = 0; i < ROW_STARTS; i++) starts.push(top + (across * i) / ROW_STARTS);
  }
  let best: PlantPosition[] = [];
  for (const first of starts) {
    const grid = gridFrom(points, first, box.y + box.h, along, across, reach, stagger, box);
    if (grid.length > best.length) best = grid;
  }
  return best;
}

/** How many places to try for the first row of a bed that is not a rectangle. */
const ROW_STARTS = 16;

function gridFrom(
  points: Vec[],
  firstRow: number,
  end: number,
  along: number,
  across: number,
  reach: number,
  stagger: number,
  box: { x: number; w: number },
): PlantPosition[] {
  const grid: PlantPosition[] = [];
  // Staggered rows share one lattice, so that neighbours interlock.
  const latticeSlack = (box.w - plantsAlong(0, box.w, along) * along) / 2;
  let row = 0;
  for (let y = firstRow; y + reach <= end + HAIR; y += across, row++) {
    for (const [from, to] of clearSpans(points, y - reach, y + reach)) {
      if (stagger > 0) {
        const start = box.x + latticeSlack + along / 2 + (row % 2) * stagger;
        const skip = Math.max(0, Math.ceil((from + along / 2 - start - GIVE_CM / 2) / along));
        for (let x = start + skip * along; x + along / 2 <= to + GIVE_CM / 2 + HAIR; x += along) {
          grid.push({ x, y, row });
        }
        continue;
      }
      const n = plantsAlong(from, to, along);
      const margin = (to - from - n * along) / 2;
      for (let i = 0; i < n; i++) grid.push({ x: from + margin + (i + 0.5) * along, y, row });
    }
  }
  return grid;
}

/** A strip narrower than the row spacing still takes one row down its middle. */
function singleRow(points: Vec[], box: { y: number; h: number }, along: number): PlantPosition[] {
  const y = box.y + box.h / 2;
  return spansAt(points, y).flatMap(([from, to]) => {
    const n = plantsAlong(from, to, along);
    const margin = (to - from - n * along) / 2;
    return Array.from({ length: n }, (_, i) => ({
      x: from + margin + (i + 0.5) * along,
      y,
      row: 0,
    }));
  });
}

const middleOf = ({ x, y, w, h }: Bounds): Vec => ({ x: x + w / 2, y: y + h / 2 });

/** A point well inside an outline, for one plant: the middle of the bed, unless a corner is there. */
function innerPoint(points: Vec[], box: Bounds): Vec {
  const middle = middleOf(box);
  const [aside, above] = [box.w / 10, box.h / 10];
  const isInside = clearSpans(points, middle.y - above, middle.y + above).some(
    ([from, to]) => from <= middle.x - aside && to >= middle.x + aside,
  );
  if (isInside) return middle;
  const inside = largestRectIn(points, box);
  return inside ? middleOf(inside) : middle;
}

/** Beds are measured to about this when a planting is marked out. */
const MARK_CM = 5;

/** The most plants that a rectangle has room for, whichever way the rows have to run for that. */
export function mostPlants(ground: Rect, spacing: Spacing, layout: Layout): number {
  const usual = fitPlants(ground, spacing, layout);
  const rowDirectionDeg = (usual.rowDirectionDeg + 90) % 180;
  return Math.max(usual.capacity, fitPlants(ground, spacing, layout, { rowDirectionDeg }).capacity);
}

/**
 * The part of a free rectangle that a number of plants needs, "I have twelve leeks", with the way
 * to run the rows that takes least ground. It is cut from one end, so that what is left stays in
 * one piece. Null when they do not all fit.
 */
export function regionForCount(
  free: Rect,
  spacing: Spacing,
  layout: Layout,
  plantCount: number,
  options: Pick<FitOptions, 'rowDirectionDeg'> = {},
): { region: Rect; rowDirectionDeg: number } | null {
  const alongX = free.w >= free.h;
  const whole = alongX ? free.w : free.h;
  const directions =
    options.rowDirectionDeg === undefined
      ? alongX
        ? [90, 0]
        : [0, 90]
      : [options.rowDirectionDeg];
  let best: { region: Rect; rowDirectionDeg: number } | null = null;
  let shortest = Number.POSITIVE_INFINITY;
  for (const rowDirectionDeg of directions) {
    const least = depthOfOne(spacing, layout, rowDirectionDeg, alongX);
    for (let step = Math.ceil(least / MARK_CM) * MARK_CM; ; step += MARK_CM) {
      const length = Math.min(step, whole);
      if (length >= shortest) break;
      const region: Rect = alongX ? { ...free, w: length } : { ...free, h: length };
      const { capacity, tight } = fitPlants(region, spacing, layout, { rowDirectionDeg });
      if (capacity >= plantCount && (!tight || length === whole)) {
        best = { region, rowDirectionDeg };
        shortest = length;
        break;
      }
      if (length === whole) break;
    }
  }
  return best;
}

/** How much of a bed's length one plant or one row takes up, so that a strip is never thinner. */
function depthOfOne(
  spacing: Spacing,
  layout: Layout,
  rowDirectionDeg: number,
  alongX: boolean,
): number {
  if (layout === 'broadcast') return MARK_CM;
  if (layout === 'block') return blockSpacing(spacing);
  const turn = ((rowDirectionDeg - (alongX ? 0 : 90)) * Math.PI) / 180;
  const isAcross = Math.abs(Math.sin(turn)) > 0.7;
  return isAcross || layout === 'single' ? spacing.betweenRowCm : spacing.inRowCm;
}
