/** Moves this year's crops on to next year's beds. */
import { addDays, daysBetween } from '../dates';
import { areaM2, centroid } from '../geometry';
import type { Bed, Crop, ISODate, Planting } from '../types';
import {
  costOfRepeat,
  type RotationCheck,
  type RotationLevel,
  rotationCheck,
  worstLevel,
} from './check';
import { groundSpan, growingSeason } from './ground';
import { countsAs } from './groups';
import {
  bedHistory,
  type HistoryCrop,
  hasLapsed,
  type RotationContext,
  soilDiseases,
} from './history';
import { courseFor, type RotationScheme, rotatingBeds, rotatingGroups } from './scheme';

export interface CropMove {
  fromBedId: string;
  /** Null when no bed is left for them, or only ones with a disease in the soil. */
  toBedId: string | null;
  /** This year's plantings that move together, to copy into the new bed. */
  plantings: Planting[];
  /** The most serious of `checks`. Null when they have no bed. */
  level: RotationLevel | null;
  /** The check of each planting in its new bed, by planting id. */
  checks: Record<string, RotationCheck>;
  /** Set when the last crop in the new bed is still there on the day these would go in. */
  freeFrom?: ISODate;
}

export interface NextYearPlan {
  year: number;
  moves: CropMove[];
  /** Beds that already hold crops for that year, so nothing was moved into them. */
  alreadyPlanned: string[];
}

/** From 0 to 100 for a repeat, and three times that for a disease. */
const costOf = (check: RotationCheck): number => 100 * costOfRepeat(check, 3);
/** The most that waiting for a full bed can cost: better than following a bed full of its family. */
const LONGEST_WAIT = 60;

const nextYear = (date: ISODate) => addDays(date, 365);
const isGreenManure = (crop: Crop | undefined) => crop?.rotationGroup === 'green-manure';

/**
 * Suggests where everything grown in the season `fromYear` could go the year after. What shared a
 * bed stays together, because it shared netting, feeding and timing. Perennials stay where they
 * are, green manures are left out, and beds that already have crops for the new year are not used.
 * The best overall match is found, not the first that works.
 */
export function planNextYear(
  beds: readonly Bed[],
  ctx: RotationContext,
  fromYear: number,
  scheme?: RotationScheme,
): NextYearPlan {
  const year = fromYear + 1;
  const open = rotatingBeds(beds, ctx, year);
  const histories = new Map(open.map((bed) => [bed.id, bedHistory(bed.id, ctx, year)]));
  // A green manure cut down by summer, or sown after it, leaves the bed free for the year's crop.
  const summer = `${year}-06-30`;
  const holds = ({ failed, greenManure, from, to }: HistoryCrop) =>
    !failed && (!greenManure || ((from ?? '') <= summer && (to ?? '') > summer));
  const isPlanned = (bed: Bed) =>
    histories.get(bed.id)?.some((h) => {
      return h.crops.some((c) => (h.year === year || c.greenManure) && holds(c));
    }) ?? false;
  const targets = open.filter((bed) => !isPlanned(bed));

  const sets = beds.flatMap((bed) => {
    const grown = ctx.plantings.filter((p) => {
      const crop = ctx.crops(p.cropId);
      if (p.bedId !== bed.id || p.deletedAt !== null || !crop || isGreenManure(crop)) return false;
      if (crop.lifecycle === 'perennial') return false;
      return growingSeason(groundSpan(p, crop), p.seasonYear) === fromYear;
    });
    // A sowing that failed, or that nobody got round to, is still wanted next year. But not twice, if
    // another one came up.
    const cameUp = (p: Planting) => {
      const crop = ctx.crops(p.cropId);
      return !p.failed && crop !== undefined && !hasLapsed(p, crop, ctx);
    };
    const plantings = grown.filter(
      (p) => cameUp(p) || !grown.some((q) => cameUp(q) && q.cropId === p.cropId),
    );
    return plantings.length > 0 ? [{ bed, plantings }] : [];
  });

  const largest = Math.max(1, ...beds.map((b) => areaM2(b.shape)));
  const options = sets.map(({ bed, plantings }) => {
    const moved = plantings.flatMap((p) => {
      const crop = ctx.crops(p.cropId);
      if (!crop) return [];
      const { from, to } = groundSpan(p, crop);
      const variety = crop.varieties.find((v) => v.id === p.varietyId);
      return {
        id: p.id,
        crop,
        year: p.seasonYear + 1,
        from: from && nextYear(from),
        to: to && nextYear(to),
        ...(variety ? { variety } : {}),
      };
    });
    const goesIn = moved.flatMap((m) => m.from ?? []).sort()[0];

    return targets.map((target, order) => {
      const history = histories.get(target.id) ?? [];
      const diseases = soilDiseases(target.id, ctx);
      const checks: Record<string, RotationCheck> = {};
      let cost = 0;
      for (const { id, ...candidate } of moved) {
        const check = rotationCheck(candidate, history, diseases);
        checks[id] = check;
        cost += (costOf(check) * 0.1) / moved.length;
        const group = countsAs(candidate.crop);
        if (scheme && target.rotationSlot !== undefined && rotatingGroups.includes(group)) {
          const due = courseFor(scheme, target.rotationSlot, year);
          if (!due.includes(group)) cost += 25 / moved.length;
        }
      }
      const level = worstLevel(Object.values(checks).map((c) => c.level));
      cost += Math.max(0, ...Object.values(checks).map(costOf));

      const free = history
        .filter((h) => h.year >= fromYear)
        .flatMap((h) => h.crops)
        .flatMap((c) => (c.to && (c.from ?? '') <= (goesIn ?? '') ? c.to : []))
        .toSorted()
        .at(-1);
      const wait = goesIn && free ? daysBetween(goesIn, free) : 0;
      if (wait > 0) cost += Math.min(wait, LONGEST_WAIT);

      const [a, b] = [centroid(bed.shape), centroid(target.shape)];
      cost += (Math.abs(areaM2(bed.shape) - areaM2(target.shape)) / largest) * 20;
      cost += bed.id === target.id ? 5 : Math.hypot(a.x - b.x, a.y - b.y) / 10_000;
      const freeFrom = wait > 0 && free ? { freeFrom: free } : {};
      return { cost: cost + order * 1e-6, level, checks, ...freeFrom };
    });
  });

  const match = assign(options.map((row) => row.map((o) => o.cost)));
  return {
    year,
    alreadyPlanned: open.filter(isPlanned).map((bed) => bed.id),
    moves: sets.map(({ bed, plantings }, i) => {
      const at = match[i] ?? -1;
      const [target, option] = [targets[at], options[i]?.[at]];
      if (!target || !option || option.level === 'avoid') {
        return { fromBedId: bed.id, toBedId: null, plantings, level: null, checks: {} };
      }
      const { cost: _, ...found } = option;
      return { fromBedId: bed.id, toBedId: target.id, plantings, ...found };
    }),
  };
}

/**
 * The cheapest one-to-one match of rows to columns (the Hungarian method). Returns the column of
 * each row, or -1 for rows left over when there are fewer columns.
 */
export function assign(costs: readonly (readonly number[])[]): number[] {
  const rows = costs.length;
  const cols = costs[0]?.length ?? 0;
  if (rows === 0 || cols === 0) return costs.map(() => -1);
  if (rows > cols) {
    const turned = Array.from({ length: cols }, (_, c) => costs.map((row) => row[c] ?? 0));
    const byCol = assign(turned);
    return costs.map((_, r) => byCol.indexOf(r));
  }
  const INF = Number.POSITIVE_INFINITY;
  // 1-based, as in the textbook version: u and v are the potentials, p[j] the row matched to j.
  const u = new Array<number>(rows + 1).fill(0);
  const v = new Array<number>(cols + 1).fill(0);
  const p = new Array<number>(cols + 1).fill(0);
  const way = new Array<number>(cols + 1).fill(0);
  for (let i = 1; i <= rows; i++) {
    p[0] = i;
    let j0 = 0;
    const min = new Array<number>(cols + 1).fill(INF);
    const used = new Array<boolean>(cols + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0] ?? 0;
      let delta = INF;
      let j1 = 0;
      for (let j = 1; j <= cols; j++) {
        if (used[j]) continue;
        const current = (costs[i0 - 1]?.[j - 1] ?? 0) - (u[i0] ?? 0) - (v[j] ?? 0);
        if (current < (min[j] ?? INF)) {
          min[j] = current;
          way[j] = j0;
        }
        if ((min[j] ?? INF) < delta) {
          delta = min[j] ?? INF;
          j1 = j;
        }
      }
      for (let j = 0; j <= cols; j++) {
        if (used[j]) {
          const row = p[j] ?? 0;
          u[row] = (u[row] ?? 0) + delta;
          v[j] = (v[j] ?? 0) - delta;
        } else {
          min[j] = (min[j] ?? INF) - delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0] ?? 0;
      p[j0] = p[j1] ?? 0;
      j0 = j1;
    } while (j0 !== 0);
  }
  const result = new Array<number>(rows).fill(-1);
  for (let j = 1; j <= cols; j++) {
    const row = p[j] ?? 0;
    if (row > 0) result[row - 1] = j - 1;
  }
  return result;
}
