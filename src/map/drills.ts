/**
 * What a bed shows while its plants are too small to be drawn one by one: a line along each row, as
 * on a cropping plan, at the true distance between the rows (docs/02-design.md §5.2).
 */
import type { Paint } from '../art';
import { contains, type Vec } from '../domain/geometry';
import type { GlyphKey, Shape } from '../domain/types';
import type { PlantLook, PlantSpot } from './types';

/** The deep tone of a row and the pale tone of its dashes. `accent` is the crop's own colour. */
const tones: Record<GlyphKey, readonly [deep: Paint, pale: Paint]> = {
  allium: ['sageDeep', 'sageLight'],
  artichoke: ['sageDeep', 'silver'],
  asparagus: ['leafDeep', 'leafLime'],
  beet: ['leafDeep', 'pink'],
  brassica: ['sageDeep', 'sageLight'],
  'cane-fruit': ['leafDeep', 'leafPale'],
  cucurbit: ['leafDeep', 'leafLime'],
  flower: ['leafDeep', 'accent'],
  'green-manure': ['leafDeep', 'leafLime'],
  herb: ['leafDeep', 'leafPale'],
  leek: ['sageDeep', 'silver'],
  'legume-bush': ['leafDeep', 'leafLime'],
  'legume-climbing': ['leafDeep', 'strawLight'],
  potato: ['leafDeep', 'straw'],
  rhubarb: ['leafDeep', 'pink'],
  root: ['leafDeep', 'leafLime'],
  salad: ['oliveDeep', 'leafPale'],
  'soft-fruit': ['leafDeep', 'leafPale'],
  strawberry: ['leafDeep', 'cream'],
  sweetcorn: ['oliveDeep', 'strawLight'],
  tomato: ['leafDeep', 'leafLime'],
  tree: ['leafDeep', 'leafLime'],
};

/** Sown, with nothing up yet: a line drawn in the soil, and the seed in it. */
const sown: readonly [deep: Paint, pale: Paint] = ['earthDeep', 'strawLight'];

export const drillTones = ({ glyph, stage }: Pick<PlantLook, 'glyph' | 'stage'>) =>
  stage === 0 ? sown : tones[glyph];

export interface Drills {
  /** Everything is dots, which are strokes with round ends that go nowhere. */
  isDotted: boolean;
  /**
   * A line along each row, or dots for plants far apart and for patches of a scattered crop. A crop
   * that is only planned has none.
   */
  lines: string;
  lineCm: number;
  /** Short strokes on the lines, or a smaller dot on each dot. */
  dashes: string;
  dashCm: number;
}

/** A row of tiny seedlings can still be seen on a whole plot. */
const THINNEST_CM = 4;
/** Of the distance between two rows, so that the soil between them shows. */
const WIDEST_SHARE = 0.6;
/** Plants that stand this far apart are marked one by one while they are small … */
const WIDE_CM = 30;
/** … with a dot that can be seen on a whole plot, whatever little there is of the plant itself. */
const SMALLEST_DOT_CM = 14;
/** From one dash to the next: at least this, or the dashes of close plants would run together. */
const LEAST_PERIOD_CM = 14;

const n = (value: number) => Math.round(value * 10) / 10;
const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

/** Stretches of plants that stand in line, as far apart as their neighbours. A gap ends one. */
function stretches(positions: readonly PlantSpot[], inRowCm: number): PlantSpot[][] {
  const found: PlantSpot[][] = [];
  for (const p of positions) {
    const last = found.at(-1)?.at(-1);
    if (last && last.row === p.row && distance(last, p) < inRowCm * 1.5) found.at(-1)?.push(p);
    else found.push([p]);
  }
  return found;
}

/** The usual distance between neighbours in a row, or null when no row has two plants. */
function spacingInRows(positions: readonly PlantSpot[]): number | null {
  let least = Number.POSITIVE_INFINITY;
  positions.forEach((p, i) => {
    const before = positions[i - 1];
    if (before && before.row === p.row) least = Math.min(least, distance(before, p));
  });
  return Number.isFinite(least) && least > 0 ? least : null;
}

/** The shortest way between a stretch of one row and a stretch of another. */
function spacingBetweenRows(rows: readonly PlantSpot[][]): number {
  let least = Number.POSITIVE_INFINITY;
  rows.forEach((row, i) => {
    const [a, b] = [row[0], row.at(-1)];
    const next = rows.slice(i + 1).find((r) => r[0]?.row !== a?.row)?.[0];
    if (!a || !b || !next) return;
    const length = distance(a, b);
    const across =
      length === 0
        ? distance(a, next)
        : Math.abs((b.x - a.x) * (next.y - a.y) - (b.y - a.y) * (next.x - a.x)) / length;
    if (across > 0) least = Math.min(least, across);
  });
  return least;
}

/** Where to start or end a stroke so that it, with its end, stays on the soil. */
function onSoil(end: Vec, towards: Vec, soil: Shape | undefined, half: number): Vec {
  if (!soil) return end;
  const length = distance(end, towards);
  if (length === 0) return end;
  const way = { x: (towards.x - end.x) / length, y: (towards.y - end.y) / length };
  for (let back = 0; back < length; back += 1) {
    const p = { x: end.x + way.x * back, y: end.y + way.y * back };
    if (contains(soil, { x: p.x - way.x * half, y: p.y - way.y * half })) return p;
  }
  return end;
}

/** A dot for each plant, with a pale one in it. */
function dotted(positions: readonly Vec[], lineCm: number): Drills {
  const dots = positions.map((p) => `M${n(p.x)} ${n(p.y)}h.1`).join('');
  return { isDotted: true, lines: dots, lineCm, dashes: dots, dashCm: n(lineCm * 0.4) };
}

/**
 * The drills of a planting, in the coordinates of its bed. `soil` is what the boards leave of it.
 * What is only planned is dashes and nothing else, so that it is never taken for a crop.
 */
export function drillsOf(
  {
    positions,
    plantCm,
    spreadCm,
    planned = false,
  }: Pick<PlantLook, 'positions' | 'plantCm' | 'spreadCm' | 'planned'>,
  soil?: Shape,
): Drills {
  const inRows = positions.filter((p) => p.row !== undefined);
  if (inRows.length === 0) {
    // An even stipple for what was scattered: the patches stand 0.7 of their width apart.
    const apartCm = spreadCm * 0.7;
    const lineCm = n(Math.max(THINNEST_CM, Math.min(plantCm, apartCm) * WIDEST_SHARE));
    if (!planned) return dotted(positions, lineCm);
    const dashesOf = (half: number) =>
      positions
        .map(({ x, y }) => [n(x - half), n(x + half), n(y)] as const)
        .filter(([x1, x2, y]) => !soil || [x1, x2].every((x) => contains(soil, { x, y })))
        .map(([x1, x2, y]) => `M${x1} ${y}L${x2} ${y}`);
    // Shorter ones where the soil is too narrow for any of them.
    const lengths = [apartCm / 4, apartCm / 8, apartCm / 16];
    const dashes = lengths.map(dashesOf).find((found) => found.length > 0) ?? [];
    return { isDotted: false, lines: '', lineCm, dashes: dashes.join(''), dashCm: n(lineCm / 3) };
  }

  const inRowCm = spacingInRows(inRows) ?? spreadCm;
  if (!planned && inRowCm >= WIDE_CM && plantCm < inRowCm / 2) {
    // Plants with bare soil between them are not a line yet.
    return dotted(inRows, n(Math.max(SMALLEST_DOT_CM, plantCm * 0.8)));
  }

  const rows = stretches(inRows, inRowCm);
  const room = spacingBetweenRows(rows) * WIDEST_SHARE;
  const lineCm = n(Math.max(THINNEST_CM, Math.min(plantCm * WIDEST_SHARE, room)));
  const period = inRowCm * Math.ceil(LEAST_PERIOD_CM / inRowCm);
  const lines: string[] = [];
  const dashes: string[] = [];
  const stroke = (from: Vec, to: Vec) => `M${n(from.x)} ${n(from.y)}L${n(to.x)} ${n(to.y)}`;
  for (const row of rows) {
    const [first, last] = [row[0] as Vec, row.at(-1) as Vec];
    const length = distance(first, last);
    const way =
      length === 0
        ? { x: 1, y: 0 }
        : { x: (last.x - first.x) / length, y: (last.y - first.y) / length };
    const along = (cm: number): Vec => ({ x: first.x + way.x * cm, y: first.y + way.y * cm });
    // As far as the leaves of the last plant reach. The round end is part of that.
    const over = Math.max(0.1, (Math.min(plantCm, inRowCm) - lineCm) / 2);
    const middle = along(length / 2);
    const [from, to] = [along(-over), along(length + over)].map((end) =>
      onSoil(end, middle, soil, lineCm / 2),
    ) as [Vec, Vec];
    lines.push(stroke(from, to));
    const [start, end] = [distance(first, from), distance(first, to)];
    const isBefore = (from.x - first.x) * way.x + (from.y - first.y) * way.y < 0;
    for (let at = 0; at <= length + 0.1; at += period) {
      const half = period / 4;
      const [a, b] = [Math.max(at - half, isBefore ? -start : start), Math.min(at + half, end)];
      if (b > a) dashes.push(stroke(along(a), along(b)));
    }
  }
  return {
    isDotted: false,
    lines: planned ? '' : lines.join(''),
    lineCm,
    dashes: dashes.join(''),
    dashCm: n(lineCm / 3),
  };
}
