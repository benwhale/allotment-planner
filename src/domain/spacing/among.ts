/** Where the plants of a crop go among those of others: beans at the sweetcorn. */
import { type Bounds, contains, rotatePoint, type Vec } from '../geometry';
import type { Shape } from '../types';
import {
  type Fit,
  type FitOptions,
  fitPlants,
  type Layout,
  type PlantPosition,
  type Spacing,
} from './fit';
import { boxOf, clearSpans, GIVE_CM, HAIR, ORIGIN, plantsAlong, turned } from './spans';

/** How a crop uses the ground of its host. */
export type Way =
  | 'climbs' // one at each plant of the host, to go up it
  | 'covers' // a few that sprawl below a tall host
  | 'between' // rows of its own between those of the host
  | 'under'; // scattered over all the ground

/** A crop that joins others which are there already. */
export interface Joining extends FitOptions {
  spacing: Spacing;
  layout: Layout;
  /** What it keeps off. */
  others?: readonly Other[] | undefined;
  sprawls?: boolean | undefined;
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
export function fitAmong(region: Shape, host: Fit, way: Way, joining: Joining): Fit {
  const { spacing, layout, plantCount } = joining;
  if (way === 'under') return fitPlants(region, spacing, 'broadcast', { plantCount });
  // Round a wigwam there are no rows to go by.
  if (host.pattern === 'rings') {
    return fitBeside(region, { ...joining, others: [...(joining.others ?? []), host] });
  }
  // What stands outside its own ground is no concern of this one.
  const stands = rowsOf(host, region);
  if (stands.length === 0) return fitBeside(region, joining);
  const { rowDirectionDeg } = host;
  const isFree = roomAmong(joining, rowDirectionDeg);
  // The next plant in a row of the host can be across a path that runs into the bed.
  const isInside = (spot: Vec) => contains(region, rotatePoint(spot, ORIGIN, rowDirectionDeg));
  const [spots, tight] = {
    climbs: () => [stands.flatMap((row, n) => row.map((p) => ({ ...beside(p), row: n }))), false],
    covers: () => inGaps(region, host, stands, joining, isFree, isInside),
    between: () => {
      const ground = turned(region, rowDirectionDeg);
      const [all, isAsideOnly] = inRows(ground, host, stands, spacing, isInside);
      const free = all.filter(isFree);
      return free.length > 0 ? [free, isAsideOnly] : [all.slice(0, 1), true];
    },
  }[way]() as [PlantPosition[], boolean];
  const { inRowCm, betweenRowCm } = way === 'climbs' ? host : spacing;
  return withPlants(spots, {
    ...{ plantCount, rowDirectionDeg, inRowCm, betweenRowCm, tight },
    perStation: way === 'climbs' ? 1 : (spacing.perStation ?? 1),
    pattern: way === 'climbs' ? 'beside' : way === 'covers' ? 'gaps' : 'rows',
    // A few that sprawl are spread over the ground. All others fill whole rows first.
    order: layout === 'single' ? 'one' : way === 'covers' ? 'spread' : 'rows',
  });
}

/** Sets out a crop as if it were alone, but for the places that others take. */
export function fitBeside(region: Shape, joining: Joining): Fit {
  const { spacing, layout, plantCount, rowDirectionDeg, others = [] } = joining;
  const isInRings = spacing.grouping?.by === 'rings';
  if (others.length === 0 || layout === 'broadcast' || isInRings) {
    return fitPlants(region, spacing, layout, { rowDirectionDeg, plantCount });
  }
  const alone = fitPlants(region, spacing, layout, { rowDirectionDeg });
  const level = alone.positions.map(({ row, ...p }) => ({
    ...rotatePoint(p, ORIGIN, -alone.rowDirectionDeg),
    row,
  }));
  const free = level.filter(roomAmong(joining, alone.rowDirectionDeg));
  const isFull = free.length === 0;
  return withPlants(isFull ? level.slice(0, 1) : free, {
    ...{ ...alone, plantCount, tight: alone.tight || isFull },
    perStation: spacing.perStation ?? 1,
    order: 'rows',
  });
}

type Outcome = Pick<Fit, 'pattern' | 'inRowCm' | 'betweenRowCm' | 'rowDirectionDeg' | 'tight'> & {
  plantCount: number | undefined;
  perStation: number;
  /** Which of the places to use when there are more than plants. */
  order: 'rows' | 'spread' | 'one';
};

/** Puts so many plants on the places there are, which come with their rows level. */
function withPlants(spots: readonly PlantPosition[], outcome: Outcome): Fit {
  const { plantCount, perStation, order, ...rest } = outcome;
  const most = order === 'one' ? 1 : spots.length;
  const wanted = Math.min(most, Math.ceil((plantCount ?? most * perStation) / perStation));
  const used = order === 'rows' ? spots.slice(0, wanted) : spread(spots, wanted);
  return {
    ...rest,
    positions: used.map(({ row, ...p }) => ({
      ...rotatePoint(p, ORIGIN, rest.rowDirectionDeg),
      row,
    })),
    // What was counted or typed is what is there, also when more fit or fewer.
    count: plantCount ?? most * perStation,
    capacity: most * perStation,
    rows: new Set(used.map((p) => p.row)).size,
  };
}

/** Tells whether a plant has room on a spot, seen with the rows level, among those that are there. */
function roomAmong(
  { spacing: { inRowCm }, others = [], sprawls }: Joining,
  rowDirectionDeg: number,
): (spot: Vec) => boolean {
  const taken = others.flatMap((other) => {
    const near = (inRowCm + Math.min(other.inRowCm, WIDEST_CM)) / 4;
    // Two that sprawl share the ground between them, so that it takes no more plants than of one.
    const cm = sprawls && other.sprawls ? inRowCm * NEAR_ENOUGH : near;
    return other.positions.map((p) => ({ ...rotatePoint(p, ORIGIN, -rowDirectionDeg), cm }));
  });
  if (taken.length === 0) return () => true;
  // There can be thousands, so only those in the cells around a spot are looked at.
  const size = Math.max(...new Set(taken.map((t) => t.cm)));
  const cell = (cm: number) => Math.floor(cm / size);
  const cells = new Map<string, typeof taken>();
  for (const t of taken) {
    const key = `${cell(t.x)},${cell(t.y)}`;
    const found = cells.get(key);
    if (found) found.push(t);
    else cells.set(key, [t]);
  }
  const around = [-1, 0, 1];
  return (spot) =>
    around.every((dx) =>
      around.every((dy) =>
        (cells.get(`${cell(spot.x) + dx},${cell(spot.y) + dy}`) ?? []).every(
          (t) => distance(t, spot) >= t.cm,
        ),
      ),
    );
}

const beside = ({ x, y }: Vec): Vec => ({ x: x + BESIDE_CM, y });

/** The host's plants on a piece of ground, row by row, turned so that the rows lie level. */
function rowsOf({ positions, rowDirectionDeg }: Fit, region: Shape): Vec[][] {
  const rows = new Map<number, Vec[]>();
  for (const { row, ...p } of positions.filter((q) => contains(region, q))) {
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

/** Asked for thousands of times, for which `Math.hypot` is too slow. */
const distance = (a: Vec, b: Vec): number => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);

// ── Rows between rows ────────────────────────────────────────────────────────

/** How much of the way to the next row of the host has to stay free on either side of a row. */
const CLEAR_SHARE = 0.3;

/** Rows of its own between the rows of the host, and beside the outer ones where there is room. */
function inRows(
  points: Vec[],
  host: Fit,
  stands: Vec[][],
  spacing: Spacing,
  isInside: (spot: Vec) => boolean,
): [PlantPosition[], boolean] {
  const { inRowCm: along, betweenRowCm: across } = spacing;
  const reach = (Math.min(across, host.betweenRowCm) - GIVE_CM) / 2;
  const levels = levelsFor(boxOf(points), stands.map(levelOf), host, across);
  const rows = levels.map((y) => {
    // Plants as large as the host's stand in the gaps, and small ones run on past them.
    const gaps =
      along < host.inRowCm ? [] : gapsIn(nearestRow(stands, y)).filter((x) => isInside({ x, y }));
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
  const y = levelOf(row);
  const between = gapsIn(row).filter((x) => isInside({ x, y }));
  const gaps = apart(between, along * NEAR_ENOUGH).map((x) => ({ x, y }));
  const spots = gaps.length > 0 ? gaps : row.slice(0, 1).map(beside);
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

/** How far apart the places are that are looked at, besides the gaps between the host's plants. */
const LOOK_EVERY_CM = 10;
/** Nearer than this to the foot of the host they would root in the same soil. */
const CLEAR_CM = 50;

/**
 * Set out as if they were alone in the bed, each moved to where the host and the others leave room.
 * With another that sprawls they share the ground, so that it takes no more of both than of one.
 */
function inGaps(
  region: Shape,
  host: Fit,
  stands: Vec[][],
  { spacing: { inRowCm, betweenRowCm }, others = [] }: Joining,
  isFree: (spot: Vec) => boolean,
  isInside: (spot: Vec) => boolean,
): [PlantPosition[], boolean] {
  const { rowDirectionDeg } = host;
  const level = ({ row, ...p }: PlantPosition) => ({
    ...rotatePoint(p, ORIGIN, -rowDirectionDeg),
    row,
  });
  const alone = fitPlants(region, { inRowCm, betweenRowCm }, 'block', { rowDirectionDeg });
  const ideals = alone.positions.map(level);
  const open = others
    .filter((o) => o.sprawls)
    .flatMap((o) => o.positions.map(level))
    .reduce((left, there) => {
      const taken = Math.min(...left.map((p) => distance(p, there)));
      return left.filter((p) => distance(p, there) > taken);
    }, ideals);
  const plants = stands.flat();
  // In the middle of four plants it is as far from them as it can be.
  const wide = Math.min(CLEAR_CM, Math.max(host.inRowCm, host.betweenRowCm) * 0.7);
  const places = [
    ...ideals.map(({ x, y }) => ({ x, y })),
    ...gapsBetween(stands).filter(isInside),
    ...everywhereIn(turned(region, rowDirectionDeg)),
  ];
  const free = places.filter(isFree);
  const used: PlantPosition[] = [];
  const nearestTo = (ideal: Vec, from: Vec[]): Vec | undefined => {
    let best: { spot: Vec; cost: number; room: number } | undefined;
    for (const spot of from) {
      const away = distance(spot, ideal);
      if (best && away > best.cost + HAIR) continue;
      const room = nearest(used, spot);
      if (room < inRowCm * NEAR_ENOUGH) continue;
      // Being clear of the host counts for more than being in the right place.
      const cost = away + Math.max(0, wide - nearest(plants, spot)) * 4;
      const isBetter =
        !best || cost < best.cost - HAIR || (cost < best.cost + HAIR && room > best.room);
      if (isBetter) best = { spot, cost, room };
    }
    return best?.spot;
  };
  for (const { row, ...ideal } of open) {
    const spot = nearestTo(ideal, free);
    if (spot) used.push({ ...spot, row });
  }
  if (used.length > 0) return [used, alone.tight];
  const { row, ...ideal } = ideals[0] as PlantPosition;
  return [[{ ...(nearestTo(ideal, free.length > 0 ? free : places) ?? ideal), row }], true];
}

const nearest = (plants: readonly Vec[], spot: Vec): number =>
  Math.min(...plants.map((p) => distance(p, spot)));

/** The middles between four plants, or between two where there is only one row. */
function gapsBetween(stands: Vec[][]): Vec[] {
  const [only = []] = stands;
  if (stands.length === 1) return gapsIn(only).map((x) => ({ x, y: levelOf(only) }));
  return stands.slice(1).flatMap((row, i) => {
    const above = stands[i] as Vec[];
    return gapsIn(above).map((x) => ({ x, y: (levelOf(above) + levelOf(row)) / 2 }));
  });
}

/** Places all over a piece of ground, a little way in from its edges. */
function everywhereIn(points: Vec[]): Vec[] {
  const box = boxOf(points);
  const half = LOOK_EVERY_CM / 2;
  const steps = (size: number) =>
    Array.from({ length: Math.ceil(size / LOOK_EVERY_CM) }, (_, i) => (i + 0.5) * LOOK_EVERY_CM);
  return steps(box.h).flatMap((dy) => {
    const y = box.y + dy;
    const spans = clearSpans(points, y - half, y + half);
    return steps(box.w)
      .map((dx) => box.x + dx)
      .filter((x) => spans.some(([from, to]) => x - half >= from - HAIR && x + half <= to + HAIR))
      .map((x) => ({ x, y }));
  });
}
