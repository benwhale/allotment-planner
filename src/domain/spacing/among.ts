/** Where the plants of one crop go among those of another, its host: beans at the sweetcorn. */
import { type Bounds, rotatePoint, type Vec } from '../geometry';
import type { Shape } from '../types';
import { type Fit, fitPlants, type Layout, type PlantPosition, type Spacing } from './fit';
import { boxOf, clearSpans, GIVE_CM, HAIR, ORIGIN, plantsAlong, turned } from './spans';

/** How a crop uses the ground of its host. */
export type Way =
  | 'climbs' // one at each plant of the host, to go up it
  | 'covers' // a few that sprawl below a tall host
  | 'between' // rows of its own between those of the host
  | 'under'; // scattered over all the ground

export interface Guest {
  way: Way;
  spacing: Spacing;
  layout: Layout;
  plantCount?: number | undefined;
  /** Other crops that are there already, to keep off. */
  others?: readonly Other[] | undefined;
}

type Other = Pick<Fit, 'positions' | 'inRowCm'> & { sprawls?: boolean | undefined };

/** How far from the foot of its host a climber goes in. */
const BESIDE_CM = 8;
/** Of what sprawls, only the middle keeps others away. Its stems find their way round them. */
const WIDEST_CM = 60;
/** Plants this near to their spacing are not too close. */
const NEAR_ENOUGH = 0.75;

/**
 * Sets out a crop on ground that another one is set out on already. Its rows follow the host's,
 * and its plants keep as far from the host's as they can.
 */
export function fitAmong(region: Shape, host: Fit, guest: Guest): Fit {
  const { way, spacing, layout, plantCount, others = [] } = guest;
  if (way === 'under' || host.positions.length === 0) {
    return fitPlants(region, spacing, way === 'under' ? 'broadcast' : layout, { plantCount });
  }
  const { rowDirectionDeg } = host;
  const stands = rowsOf(host);
  const isClear = (spot: Vec, { positions }: Other, cm: number) =>
    positions.every((p) => distance(rotatePoint(p, ORIGIN, -rowDirectionDeg), spot) >= cm);
  const isFree = (spot: Vec) =>
    others.every((other) =>
      isClear(spot, other, (spacing.inRowCm + Math.min(other.inRowCm, WIDEST_CM)) / 4),
    );
  // Two that sprawl share the ground between them, so that it takes no more plants than of one.
  const isOpen = (spot: Vec) =>
    others.every((o) => !o.sprawls || isClear(spot, o, spacing.inRowCm * NEAR_ENOUGH));
  const [spots, isTight] = {
    climbs: () => [stands.flatMap((row, n) => row.map((p) => ({ ...beside(p), row: n }))), false],
    covers: () => inGaps(region, host, stands, spacing, { isFree, isOpen }),
    between: () => {
      const [all, isAsideOnly] = inRows(turned(region, rowDirectionDeg), host, stands, spacing);
      const free = all.filter(isFree);
      return free.length > 0 ? [free, isAsideOnly] : [all.slice(0, 1), true];
    },
  }[way]() as [PlantPosition[], boolean];
  const perStation = way === 'climbs' ? 1 : (spacing.perStation ?? 1);
  const capacity = spots.length * perStation;
  const wanted = Math.min(spots.length, Math.ceil((plantCount ?? capacity) / perStation));
  // A few that sprawl are spread over the ground. All others fill whole rows first.
  const used = way === 'covers' ? spread(spots, wanted) : spots.slice(0, wanted);
  return {
    positions: used.map(({ row, ...p }) => ({ ...rotatePoint(p, ORIGIN, rowDirectionDeg), row })),
    count: Math.min(plantCount ?? capacity, capacity),
    capacity,
    rows: new Set(used.map((p) => p.row)).size,
    pattern: way === 'climbs' ? 'beside' : 'rows',
    inRowCm: way === 'climbs' ? host.inRowCm : spacing.inRowCm,
    betweenRowCm: way === 'climbs' ? host.betweenRowCm : spacing.betweenRowCm,
    rowDirectionDeg,
    tight: isTight,
  };
}

const beside = ({ x, y }: Vec): Vec => ({ x: x + BESIDE_CM, y });

/** The host's plants, row by row, turned so that the rows lie level. */
function rowsOf({ positions, rowDirectionDeg }: Fit): Vec[][] {
  const rows = new Map<number, Vec[]>();
  for (const { row, ...p } of positions) {
    const level = rotatePoint(p, ORIGIN, -rowDirectionDeg);
    rows.set(row, [...(rows.get(row) ?? []), level]);
  }
  return [...rows.values()]
    .map((row) => row.sort((a, b) => a.x - b.x))
    .sort((a, b) => levelOf(a) - levelOf(b));
}

const levelOf = (row: readonly Vec[]): number => row[0]?.y ?? 0;

/** The middles of the gaps between neighbours in a row. */
const gapsIn = (row: readonly Vec[]): number[] =>
  row.slice(1).map((p, i) => (p.x + (row[i] as Vec).x) / 2);

/** So many of a list, evenly from all of it. */
const spread = <T>(all: readonly T[], count: number): T[] =>
  Array.from({ length: count }, (_, i) => all[Math.floor(((i + 0.5) * all.length) / count)] as T);

const distance = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);

// ── Rows between rows ────────────────────────────────────────────────────────

/** How much of the way to the next row of the host has to stay free on either side of a row. */
const CLEAR_SHARE = 0.3;

/** Rows of its own between the rows of the host, and beside the outer ones where there is room. */
function inRows(
  points: Vec[],
  host: Fit,
  stands: Vec[][],
  spacing: Spacing,
): [PlantPosition[], boolean] {
  const { inRowCm: along, betweenRowCm: across } = spacing;
  const reach = (Math.min(across, host.betweenRowCm) - GIVE_CM) / 2;
  const levels = levelsFor(boxOf(points), stands.map(levelOf), host, across);
  const rows = levels.map((y) => {
    // Plants as large as the host's stand in the gaps, and small ones run on past them.
    const gaps = along < host.inRowCm ? [] : gapsIn(nearestRow(stands, y));
    const inGap = (x: number) => {
      const i = gaps.findIndex((gap) => Math.abs(gap - x) <= host.inRowCm / 2 + HAIR);
      // Each gap takes one, so it is gone after that.
      return i < 0 ? x : (gaps.splice(0, i + 1).at(-1) as number);
    };
    return clearSpans(points, y - reach, y + reach).flatMap(([from, to]) => {
      const n = plantsAlong(from, to, along);
      const margin = (to - from - n * along) / 2;
      const xs = Array.from({ length: n }, (_, i) => inGap(from + margin + (i + 0.5) * along));
      return apart(xs, along * NEAR_ENOUGH).map((x) => ({ x, y }));
    });
  });
  const kept = rows.filter((row) => row.length > 0);
  if (kept.length > 0) return [kept.flatMap((row, n) => row.map((p) => ({ ...p, row: n }))), false];
  // In a bed with room for one row only, they go between the plants in that.
  const [row = []] = stands;
  const gaps = apart(gapsIn(row), along * NEAR_ENOUGH);
  const spots =
    gaps.length > 0 ? gaps.map((x) => ({ x, y: levelOf(row) })) : row.slice(0, 1).map(beside);
  return [spots.map((p) => ({ ...p, row: 0 })), gaps.length === 0];
}

const nearestRow = (stands: Vec[][], y: number): Vec[] =>
  stands.reduce((best, row) =>
    Math.abs(levelOf(row) - y) < Math.abs(levelOf(best) - y) ? row : best,
  );

/** Where rows can run, at their own distance from one another. */
function levelsFor(box: Bounds, stands: number[], host: Fit, across: number): number[] {
  const clear = Math.max(across / 2, CLEAR_SHARE * host.betweenRowCm);
  const edge = (across - GIVE_CM) / 2;
  const levelsIn = (from: number, to: number, least: number): number[] => {
    const usable = to - from + HAIR;
    const n = usable < 0 ? least : Math.floor(usable / across) + 1;
    const first = (from + to - (n - 1) * across) / 2;
    return Array.from({ length: n }, (_, i) => first + i * across);
  };
  const [top, bottom] = [stands[0] ?? 0, stands.at(-1) ?? 0];
  const levels = [
    ...levelsIn(box.y + edge, top - clear, 0),
    ...stands.slice(1).flatMap((y, i) => levelsIn((stands[i] as number) + clear, y - clear, 1)),
    ...levelsIn(bottom + clear, box.y + box.h - edge, 0),
  ];
  // Of rows that would crowd each other, those that lie most evenly in the bed.
  const offCentre = (ys: number[]) =>
    Math.abs(((ys[0] ?? 0) + (ys.at(-1) ?? 0)) / 2 - box.y - box.h / 2);
  return levels
    .map((_, i) => apart(levels.slice(i), across * NEAR_ENOUGH))
    .reduce((best, ys) => {
      const isLevel = ys.length === best.length && offCentre(ys) < offCentre(best) - HAIR;
      return ys.length > best.length || isLevel ? ys : best;
    }, []);
}

/** From the first on, those that are at least so far from the one before. */
function apart(values: readonly number[], least: number): number[] {
  const kept: number[] = [];
  for (const value of values) {
    if (kept.length === 0 || value - (kept.at(-1) as number) >= least - HAIR) kept.push(value);
  }
  return kept;
}

// ── A few that sprawl ────────────────────────────────────────────────────────

/** Set out as if they were alone in the bed, with each moved into the nearest gap. */
function inGaps(
  region: Shape,
  host: Fit,
  stands: Vec[][],
  { inRowCm, betweenRowCm }: Spacing,
  { isFree, isOpen }: Record<'isFree' | 'isOpen', (spot: Vec) => boolean>,
): [PlantPosition[], boolean] {
  const { rowDirectionDeg } = host;
  const alone = fitPlants(region, { inRowCm, betweenRowCm }, 'block', { rowDirectionDeg });
  const level = alone.positions.map((p) => ({
    ...rotatePoint(p, ORIGIN, -rowDirectionDeg),
    row: p.row,
  }));
  const open = level.filter(isOpen);
  const plants = stands.flat();
  const lanes = stands.slice(1).map((row, i) => {
    const above = stands[i] as Vec[];
    const y = (levelOf(above) + levelOf(row)) / 2;
    return gapsIn(above).map((x) => ({ x, y }));
  });
  const [only = []] = stands;
  const all = lanes.length > 0 ? lanes.flat() : gapsIn(only).map((x) => ({ x, y: levelOf(only) }));
  const free = all.filter(isFree);
  const gaps = free.length > 0 ? free : all;
  const near = Math.max(host.inRowCm, host.betweenRowCm);
  const used: PlantPosition[] = [];
  for (const { row, ...ideal } of open.length > 0 ? open : level.slice(0, 1)) {
    const room = (spot: Vec) => Math.min(...used.map((u) => distance(u, spot)));
    const [best] = gaps
      .map((gap) => ({ ...gap, off: Math.round(distance(gap, ideal)) }))
      .filter((gap) => gap.off <= near && room(gap) > near / 2)
      // Of gaps that are equally near, the one with most room.
      .sort((a, b) => a.off - b.off || room(b) - room(a));
    const isOnHost = plants.some((plant) => distance(plant, ideal) < near / 4);
    const aside = isOnHost ? { x: ideal.x + near / 2, y: ideal.y } : ideal;
    used.push({ x: best?.x ?? aside.x, y: best?.y ?? aside.y, row });
  }
  return [used, alone.tight || open.length === 0];
}
