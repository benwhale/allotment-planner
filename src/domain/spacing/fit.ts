/** Where each plant goes: true positions in a region, for drawing, counting and buying seed. */
import {
  type Bounds,
  largestRectWhere,
  outline,
  rotatePoint,
  rotationOf,
  type Vec,
} from '../geometry';
import type { Crop, Planting, Rect, Shape } from '../types';
import {
  boxOf,
  clearSpans,
  GIVE_CM,
  HAIR,
  ORIGIN,
  plantsAlong,
  type Span,
  shoelace,
  spansAt,
  turned,
} from './spans';
import { type Grouping, groupingOf, supportOf } from './support';

export type Layout = Planting['layout'];
/** A crop's own spacing, or a planting's override, with what its support does to the rows. */
export type Spacing = Crop['spacing'] & {
  grouping?: Grouping | undefined;
  /** How close they may stand in a single row, where their shoots run out over the paths. */
  trailingCm?: number | undefined;
};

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
  /**
   * How the plants are set out. `scatter` is broadcast seed, which has no positions. `rings` go
   * round the foot of a wigwam each, and have a `row` of their own. Among another crop, `beside` is
   * one at each of its plants, and `gaps` a few spread out between them.
   */
  pattern: 'rows' | 'square' | 'staggered' | 'single' | 'scatter' | 'rings' | 'beside' | 'gaps';
  /** The wigwams, with the pattern `rings`. */
  rings?: Ring[] | undefined;
  inRowCm: number;
  betweenRowCm: number;
  /** The way between one pair of rows and the next, where two rows lean on each other. */
  pathCm?: number | undefined;
  rowDirectionDeg: number;
  /** The region is smaller than the space one plant needs. */
  tight: boolean;
  /** They stand closer than they otherwise would, so their shoots have to run over the paths. */
  trails?: boolean | undefined;
}

/** Where a wigwam stands. It can have more canes than plants, because a few would not hold it up. */
export interface Ring {
  at: Vec;
  acrossCm: number;
  canes: number;
}

/** Equal spacing each way for block planting: half way between the two row spacings. */
export function blockSpacing({ inRowCm, betweenRowCm, blockCm }: Spacing): number {
  return blockCm ?? (inRowCm + betweenRowCm) / 2;
}

/** What trails needs at least a metre in the row. A bush courgette or marrow stays where it is. */
const TRAILS_FROM_CM = 100;
/** Giants for the show bench need all of their ground. */
const TRAILS_TO_CM = 150;
/** The distance that the RHS gives for bush squashes, which is as close as any of them stand. */
const CLOSEST_CM = 90;

/**
 * Pumpkins and squashes stand 1.5 m apart because their shoots run for metres. In a bed with paths
 * beside it the shoots can go over those, and the plants themselves can stand two thirds as far
 * apart: three in a bed of three metres.
 */
function trailingCm({ glyph, spacing: { inRowCm } }: Parameters<typeof spacingOf>[0]) {
  const trails = glyph === 'cucurbit' && inRowCm >= TRAILS_FROM_CM && inRowCm <= TRAILS_TO_CM;
  return trails ? Math.max(CLOSEST_CM, Math.round((inRowCm * 2) / 3)) : undefined;
}

/**
 * The spacing in force for a planting: its own where it has one, otherwise the crop's. It goes with
 * the support that the planting has on ground of its own.
 */
export function spacingOf(
  crop: Pick<Crop, 'spacing' | 'height' | 'supports'> & { glyph?: Crop['glyph'] },
  planting: { [K in 'spacing' | 'support']?: Planting[K] | undefined } = {},
): Spacing {
  const { perStation, betweenRowCm } = crop.spacing;
  const grouping = groupingOf(supportOf(planting, crop, false));
  const apartCm = grouping?.by === 'pairs' ? grouping.apartCm : betweenRowCm;
  const closeCm = planting.spacing ? undefined : trailingCm(crop);
  return {
    ...(planting.spacing
      ? { ...planting.spacing, ...(perStation === undefined ? {} : { perStation }) }
      : { ...crop.spacing, betweenRowCm: Math.min(betweenRowCm, apartCm) }),
    ...(grouping && { grouping }),
    ...(closeCm && { trailingCm: closeCm }),
  };
}

/**
 * Sets out plants so that each has its whole space inside the region: half a spacing from every
 * edge, as rows of `floor(length / spacing)`. A region too small for one plant still takes one.
 * What trails stands closer in a single row, but only when more are asked for than fit otherwise.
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

  if (spacing.grouping?.by === 'rings') {
    return ringsIn(upright, box, spacing, spacing.grouping, direction, options.plantCount);
  }

  let pattern: 'rows' | 'square' | 'staggered' = 'rows';
  const pathCm = spacing.grouping?.pathCm;
  let grid = bestGrid(upright, box, spacing.inRowCm, spacing.betweenRowCm, 0, pathCm);
  let [inRowCm, betweenRowCm] = [spacing.inRowCm, spacing.betweenRowCm];
  // Two rows that lean on each other are rows, whatever was picked before that support was.
  if (layout === 'block' && !spacing.grouping) {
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

  const usualCapacity = grid.length;
  let most = grid.length;
  let trails = false;
  if (layout === 'rows' && spacing.trailingCm && new Set(grid.map(({ row }) => row)).size === 1) {
    const close = bestGrid(upright, box, spacing.trailingCm, spacing.betweenRowCm, 0, pathCm);
    most = Math.max(most, close.length);
    trails = most > usualCapacity && (options.plantCount ?? 0) > usualCapacity * perStation;
    if (trails) [grid, inRowCm] = [close, spacing.trailingCm];
  }

  const tight = grid.length === 0;
  if (tight) grid = [{ ...innerPoint(upright, box), row: 0 }];
  const capacity = Math.max(grid.length, most) * perStation;
  const wanted =
    options.plantCount === undefined
      ? grid.length
      : Math.min(grid.length, Math.ceil(options.plantCount / perStation));
  const used = grid.slice(0, wanted);
  return {
    ...base,
    tight,
    positions: used.map(({ x, y, row }) => ({ ...rotatePoint({ x, y }, ORIGIN, direction), row })),
    count: options.plantCount ?? grid.length * perStation,
    capacity,
    rows: new Set(used.map((p) => p.row)).size,
    pattern,
    inRowCm,
    betweenRowCm,
    pathCm,
    ...(trails && { trails }),
  };
}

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
  /** Rows go in pairs, with this between one pair and the next. */
  pathCm?: number,
): PlantPosition[] {
  const grid = gridIn(points, box, along, across, stagger, pathCm);
  if (isRectangle(points, box)) return grid;
  const inside = largestRectIn(points, box);
  if (!inside) return grid;
  const plain = gridIn(outline(inside), inside, along, across, stagger, pathCm);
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
  pathCm: number | undefined,
): PlantPosition[] {
  // Staggered rows stand closer than a plant is wide, so the outer ones keep the full half width.
  const reach = (stagger > 0 ? along : across) / 2 - GIVE_CM / 2;
  const room = box.h - 2 * reach;
  const slack = room - depthOfRows(room, across, pathCm);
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
    const levels = levelsFrom(first, box.y + box.h - reach, across, pathCm);
    const grid = gridOn(points, levels, along, reach, stagger, box);
    if (grid.length > best.length) best = grid;
  }
  return best;
}

/** How far it is from the first row to the last of those that there is room for. */
function depthOfRows(room: number, across: number, pathCm: number | undefined): number {
  if (pathCm === undefined) return Math.max(0, Math.floor((room + HAIR) / across)) * across;
  const pairs = Math.floor((room + pathCm + HAIR) / (across + pathCm));
  return pairs * across + Math.max(0, pairs - 1) * pathCm;
}

/** Where the rows run from the first one on. Of a pair there are both, or only one in all. */
function levelsFrom(
  first: number,
  last: number,
  across: number,
  pathCm: number | undefined,
): number[] {
  const levels: number[] = [];
  if (pathCm === undefined) {
    for (let y = first; y <= last + HAIR; y += across) levels.push(y);
    return levels;
  }
  for (let y = first; y + across <= last + HAIR; y += across + pathCm) levels.push(y, y + across);
  return levels.length > 0 || first > last + HAIR ? levels : [first];
}

/** How many places to try for the first row of a bed that is not a rectangle. */
const ROW_STARTS = 16;

function gridOn(
  points: Vec[],
  levels: readonly number[],
  along: number,
  reach: number,
  stagger: number,
  box: { x: number; w: number },
): PlantPosition[] {
  const grid: PlantPosition[] = [];
  // Staggered rows share one lattice, so that neighbours interlock.
  const latticeSlack = (box.w - plantsAlong(0, box.w, along) * along) / 2;
  for (const [row, y] of levels.entries()) {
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

/** A ring smaller than this has its canes so steep that they fall over. */
const SMALLEST_RING_CM = 40;
/** Nobody measures one out more exactly than this. */
const RING_STEP_CM = 5;

/**
 * Plants at the feet of wigwams, as many of those as there is room for, all of the same size. They
 * share the plants between them, so that none is left with only a few.
 */
function ringsIn(
  points: Vec[],
  box: Bounds,
  { inRowCm, perStation = 1 }: Spacing,
  { acrossCm: widest, everyCm, least, pathCm }: Extract<Grouping, { by: 'rings' }>,
  direction: number,
  plantCount: number | undefined,
): Fit {
  const ground = isRectangle(points, box) ? box : (largestRectIn(points, box) ?? box);
  // Each has half its spacing to the edge, as in a row, but what grows upwards spreads only so far.
  const reachCm = Math.min(inRowCm, 2 * everyCm);
  const room = Math.min(ground.w, ground.h) - reachCm + GIVE_CM;
  const whole = Math.floor(room / RING_STEP_CM) * RING_STEP_CM;
  const acrossCm = Math.max(SMALLEST_RING_CM, Math.min(widest, whole));
  const roundCm = Math.PI * acrossCm;
  // Beans go one to a cane, which is further apart than in a row. A squash needs more than that.
  const most = Math.max(1, Math.floor((roundCm + HAIR) / Math.max(everyCm, inRowCm)));
  const middles = (from: number, size: number): number[] => {
    const pitch = acrossCm + pathCm;
    const n = Math.max(1, Math.floor((size - reachCm + pathCm + GIVE_CM) / pitch));
    return Array.from({ length: n }, (_, i) => from + size / 2 + (i - (n - 1) / 2) * pitch);
  };
  const xs = middles(ground.x, ground.w);
  const places = middles(ground.y, ground.h).flatMap((y) => xs.map((x) => ({ x, y })));
  const capacity = places.length * most * perStation;
  const stations = Math.min(places.length * most, Math.ceil((plantCount ?? capacity) / perStation));
  const used = places.slice(0, Math.max(1, Math.ceil(stations / most)));
  const there = used.map((at, row) => {
    // The first few take one more when it does not come out even.
    const plants = Math.floor((stations + used.length - 1 - row) / used.length);
    const canes = Math.max(least, plants);
    const feet = Array.from({ length: plants }, (_, i) => {
      const turn = (2 * Math.PI * Math.floor((i * canes) / plants)) / canes - Math.PI / 2;
      const [x, y] = [Math.cos(turn), Math.sin(turn)].map((v) => (v * acrossCm) / 2);
      return { x: at.x + (x as number), y: at.y + (y as number) };
    });
    return { at, canes, feet, row };
  });
  return {
    positions: there.flatMap(({ feet, row }) =>
      feet.map((foot) => ({ ...rotatePoint(foot, ORIGIN, direction), row })),
    ),
    rings: there.map(({ at, canes }) => ({
      at: rotatePoint(at, ORIGIN, direction),
      acrossCm,
      canes,
    })),
    count: plantCount ?? capacity,
    capacity,
    rows: used.length,
    pattern: 'rings',
    inRowCm: roundCm / most,
    betweenRowCm: acrossCm + pathCm,
    rowDirectionDeg: direction,
    tight: room < SMALLEST_RING_CM,
  };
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
 * one piece. Null when they do not all fit. What trails only stands closer than usual where there is
 * no room for all of them otherwise.
 */
export function regionForCount(
  free: Rect,
  spacing: Spacing,
  layout: Layout,
  plantCount: number,
  options: Pick<FitOptions, 'rowDirectionDeg'> = {},
): { region: Rect; rowDirectionDeg: number } | null {
  if (spacing.trailingCm) {
    const apart = { ...spacing, trailingCm: undefined };
    const usual = regionForCount(free, apart, layout, plantCount, options);
    if (usual) return usual;
  }
  const alongX = free.w >= free.h;
  const whole = alongX ? free.w : free.h;
  const directions =
    options.rowDirectionDeg === undefined
      ? alongX
        ? [90, 0]
        : [0, 90]
      : [options.rowDirectionDeg];
  const shortest = (isGood: (fit: Fit) => boolean) => {
    let best: { region: Rect; rowDirectionDeg: number } | null = null;
    let least = Number.POSITIVE_INFINITY;
    for (const rowDirectionDeg of directions) {
      const one = depthOfOne(spacing, layout, rowDirectionDeg, alongX);
      for (let step = Math.ceil(one / MARK_CM) * MARK_CM; ; step += MARK_CM) {
        const length = Math.min(step, whole);
        if (length >= least) break;
        const region: Rect = alongX ? { ...free, w: length } : { ...free, h: length };
        const fit = fitPlants(region, spacing, layout, { rowDirectionDeg, plantCount });
        if (fit.capacity >= plantCount && (!fit.tight || length === whole) && isGood(fit)) {
          best = { region, rowDirectionDeg };
          least = length;
          break;
        }
        if (length === whole) break;
      }
    }
    return best;
  };
  // One row of a pair has nothing to lean on, so there are both wherever they fit.
  const isPaired = spacing.grouping?.by === 'pairs' && plantCount > 1;
  const inTwos = isPaired
    ? shortest(({ positions }) => new Set(positions.map(({ row }) => row)).size > 1)
    : null;
  return inTwos ?? shortest(() => true);
}

/** How much of a bed's length one plant or one row takes up, so that a strip is never thinner. */
function depthOfOne(
  spacing: Spacing,
  layout: Layout,
  rowDirectionDeg: number,
  alongX: boolean,
): number {
  if (layout === 'broadcast') return MARK_CM;
  if (spacing.grouping?.by === 'rings') return SMALLEST_RING_CM + spacing.inRowCm;
  if (layout === 'block') return blockSpacing(spacing);
  const turn = ((rowDirectionDeg - (alongX ? 0 : 90)) * Math.PI) / 180;
  const isAcross = Math.abs(Math.sin(turn)) > 0.7;
  return isAcross || layout === 'single' ? spacing.betweenRowCm : spacing.inRowCm;
}
