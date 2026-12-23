/** Moves this year's crops on to next year's beds. */
import { areaM2, centroid } from '../geometry';
import type { Bed, Planting } from '../types';
import { type RotationCheck, type RotationLevel, rotationCheck, worstLevel } from './check';
import { countsAs } from './groups';
import { bedHistory, type RotationContext, soilDiseases } from './history';
import { courseFor, type RotationScheme, rotatingBeds, rotatingGroups } from './scheme';

export interface CropMove {
  fromBedId: string;
  /** Null when there is no free bed left for them. */
  toBedId: string | null;
  /** This year's plantings that move together, to copy into the new bed. */
  plantings: Planting[];
  /** The most serious of `checks`. Null when they have no bed. */
  level: RotationLevel | null;
  /** The check of each planting in its new bed, by planting id. */
  checks: Record<string, RotationCheck>;
}

export interface NextYearPlan {
  year: number;
  moves: CropMove[];
  /** Beds that already hold crops for that year, so nothing was moved into them. */
  alreadyPlanned: string[];
}

const COST: Record<RotationLevel, number> = { ok: 0, caution: 40, avoid: 100 };

/**
 * Suggests where everything grown in `fromYear` could go the year after. What shared a bed stays
 * together, because it shared netting, feeding and timing. Perennials stay where they are, green
 * manures are left out, and beds that already have crops for the new year are not used. The best
 * overall match is found, not the first that works.
 */
export function planNextYear(
  beds: readonly Bed[],
  ctx: RotationContext,
  fromYear: number,
  scheme?: RotationScheme,
): NextYearPlan {
  const year = fromYear + 1;
  const open = rotatingBeds(beds, ctx, year);
  const live = ctx.plantings.filter((p) => p.deletedAt === null && p.bedId !== null);
  const holds = new Set(live.filter((p) => p.seasonYear === year).map((p) => p.bedId));
  const targets = open.filter((bed) => !holds.has(bed.id));

  const sets = beds.flatMap((bed) => {
    const plantings = live.filter((p) => {
      const crop = ctx.crops(p.cropId);
      return (
        p.bedId === bed.id &&
        p.seasonYear === fromYear &&
        crop !== undefined &&
        crop.lifecycle !== 'perennial' &&
        crop.rotationGroup !== 'green-manure'
      );
    });
    return plantings.length > 0 ? [{ bed, plantings }] : [];
  });

  const largest = Math.max(1, ...beds.map((b) => areaM2(b.shape)));
  const options = sets.map(({ bed, plantings }) =>
    targets.map((target, order) => {
      const history = bedHistory(target.id, ctx, year);
      const diseases = soilDiseases(target.id, ctx);
      const checks: Record<string, RotationCheck> = {};
      let cost = 0;
      for (const p of plantings) {
        const crop = ctx.crops(p.cropId);
        if (!crop) continue;
        const variety = crop.varieties.find((v) => v.id === p.varietyId);
        const check = rotationCheck(
          { crop, year, ...(variety ? { variety } : {}) },
          history,
          diseases,
        );
        checks[p.id] = check;
        cost += (COST[check.level] * 0.1) / plantings.length;
        const group = countsAs(crop);
        if (scheme && target.rotationSlot !== undefined && rotatingGroups.includes(group)) {
          const due = courseFor(scheme, target.rotationSlot, year);
          if (!due.includes(group)) cost += 25 / plantings.length;
        }
      }
      cost += COST[worstLevel(Object.values(checks).map((c) => c.level))];
      const [a, b] = [centroid(bed.shape), centroid(target.shape)];
      cost += (Math.abs(areaM2(bed.shape) - areaM2(target.shape)) / largest) * 20;
      cost += bed.id === target.id ? 5 : Math.hypot(a.x - b.x, a.y - b.y) / 10_000;
      return { cost: cost + order * 1e-6, checks };
    }),
  );

  const match = assign(options.map((row) => row.map((o) => o.cost)));
  return {
    year,
    alreadyPlanned: open.filter((bed) => holds.has(bed.id)).map((bed) => bed.id),
    moves: sets.map(({ bed, plantings }, i) => {
      const target = targets[match[i] ?? -1];
      const checks = (target && options[i]?.[match[i] ?? -1]?.checks) ?? {};
      return {
        fromBedId: bed.id,
        toBedId: target?.id ?? null,
        plantings,
        level: target ? worstLevel(Object.values(checks).map((c) => c.level)) : null,
        checks,
      };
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
