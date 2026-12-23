/** What grew in a bed, year by year, and which soil diseases it holds. */
import { yearOf } from '../dates';
import type {
  Amendment,
  Crop,
  Family,
  ISODate,
  Planting,
  Problem,
  ProblemLog,
  RotationGroup,
  Shape,
} from '../types';
import { type CropLookup, countsAs, greenManureCountsAs } from './groups';

/** Everything the rotation rules read. Rows may cover every bed; each function picks its own. */
export interface RotationContext {
  plantings: readonly Planting[];
  crops: CropLookup;
  amendments?: readonly Amendment[];
  problemLogs?: readonly ProblemLog[];
  problems?: (problemId: string) => Problem | undefined;
}

export interface HistoryCrop {
  group: RotationGroup;
  family: Family;
  /** Absent for a green manure that was only written in the ledger. */
  cropId?: string;
  plantingId?: string;
  /** When it was, or is planned to be, in the ground. Null = not known. */
  from: ISODate | null;
  to: ISODate | null;
  /** Bed-local, as on the planting. Absent = the whole bed. */
  region?: Shape;
}

export interface BedYear {
  year: number;
  crops: HistoryCrop[];
  /** Each group once, in the order they were grown. */
  groups: RotationGroup[];
}

/** Newest year first. Years with nothing in them are left out. */
export type BedHistory = BedYear[];

/**
 * When a planting takes up ground in its bed: what happened if known, otherwise what is planned.
 * A crop raised elsewhere (indoors, or in a seedbed) starts when it is planted out. A perennial
 * stays until it is cleared, however often it is picked.
 */
export function groundSpan(
  { plan, actual }: Pick<Planting, 'plan' | 'actual'>,
  crop?: Pick<Crop, 'lifecycle'>,
): { from: ISODate | null; to: ISODate | null } {
  const picked = crop?.lifecycle !== 'perennial';
  return {
    from:
      actual.plantOut ?? plan.plantOut?.from ?? actual.sowDirect ?? plan.sowDirect?.from ?? null,
    to:
      actual.clear ??
      (picked ? actual.lastHarvest : undefined) ??
      plan.clear?.to ??
      (picked ? plan.lastHarvest?.to : undefined) ??
      null,
  };
}

/** A crop that failed as seed never hosted anything; one that failed as a plant did. */
function wasInGround(p: Planting): boolean {
  return !p.failed || p.actual.plantOut !== undefined || p.actual.firstHarvest !== undefined;
}

/**
 * The bed's past and planned crops by `seasonYear`. A perennial counts in every year from its first
 * until it is cleared, or until `through`.
 */
export function bedHistory(bedId: string, ctx: RotationContext, through: number): BedHistory {
  const years = new Map<number, HistoryCrop[]>();
  const add = (year: number, crop: HistoryCrop) => {
    if (year <= through) years.set(year, [...(years.get(year) ?? []), crop]);
  };

  for (const planting of ctx.plantings) {
    if (planting.bedId !== bedId || planting.deletedAt !== null || !wasInGround(planting)) continue;
    const crop = ctx.crops(planting.cropId);
    if (!crop) continue;
    const entry: HistoryCrop = {
      group: countsAs(crop),
      family: crop.family,
      cropId: crop.id,
      plantingId: planting.id,
      ...groundSpan(planting, crop),
      ...(planting.region ? { region: planting.region } : {}),
    };
    const { seasonYear } = planting;
    const stays = entry.to ? yearOf(entry.to) : through;
    const last = crop.lifecycle === 'perennial' ? Math.max(stays, seasonYear) : seasonYear;
    for (let y = seasonYear; y <= Math.min(last, through); y++) add(y, entry);
  }

  for (const line of ctx.amendments ?? []) {
    if (line.bedId !== bedId || line.deletedAt !== null) continue;
    if (line.kind !== 'green-manure-sown') continue;
    add(yearOf(line.date), { ...greenManureCountsAs(line.material), from: line.date, to: null });
  }

  return [...years]
    .sort(([a], [b]) => b - a)
    .map(([year, crops]) => {
      const inOrder = crops.toSorted((a, b) => (a.from ?? '').localeCompare(b.from ?? ''));
      return { year, crops: inOrder, groups: [...new Set(inOrder.map((c) => c.group))] };
    });
}

/**
 * How long to keep hosts out, where that is shorter than the disease survives. RHS: clubroot spores
 * last up to 20 years and white rot at least 15, potato cyst nematode needs 5 to 6 years or more,
 * and blight 4 or more (docs/research/02 §3). After `avoidYears` a host is allowed with a caution.
 */
const avoidYears: Record<string, number> = {
  clubroot: 7,
  'potato-cyst-nematode': 6,
  'late-blight': 3,
};

export interface SoilDisease {
  problemId: string;
  /** The latest year it was logged in this bed. */
  seenYear: number;
  /** Hosts are ruled out in years before this. */
  avoidUntilYear: number;
  /** It may still be in the soil in years before this. */
  persistsUntilYear: number;
  /** Rotation groups or crop ids. */
  affects: string[];
}

/**
 * Diseases logged in a bed, or on a crop in it, that stay in the soil. Marking the log as resolved
 * changes nothing here: the crop may be gone, the spores are not.
 */
export function soilDiseases(bedId: string, ctx: RotationContext): SoilDisease[] {
  const inBed = new Set(ctx.plantings.filter((p) => p.bedId === bedId).map((p) => p.id));
  const found = new Map<string, SoilDisease>();
  for (const log of ctx.problemLogs ?? []) {
    const here = log.bedId ? log.bedId === bedId : inBed.has(log.plantingId ?? '');
    if (!here || log.deletedAt !== null || !log.problemId) continue;
    const problem = ctx.problems?.(log.problemId);
    if (!problem?.soilPersistenceYears) continue;
    const seenYear = Math.max(yearOf(log.date), found.get(problem.id)?.seenYear ?? 0);
    const persists = problem.soilPersistenceYears;
    found.set(problem.id, {
      problemId: problem.id,
      seenYear,
      avoidUntilYear: seenYear + Math.min(avoidYears[problem.id] ?? persists, persists),
      persistsUntilYear: seenYear + persists,
      affects: problem.affects,
    });
  }
  return [...found.values()];
}
