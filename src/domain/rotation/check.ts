/** Whether a crop should go in a bed in a given year. */
import { overlapFraction } from '../geometry';
import type { Crop, ISODate, Planting, Reason, RotationGroup, Shape, Variety } from '../types';
import { countsAs } from './groups';
import {
  type BedHistory,
  bedHistory,
  groundSpan,
  type HistoryCrop,
  type RotationContext,
  type SoilDisease,
  soilDiseases,
} from './history';

export type RotationLevel = 'ok' | 'caution' | 'avoid';

export interface RotationRule {
  /** The group may come back this many years after it last grew: 3 allows 2024 then 2027. */
  minGapYears: number;
  /** When it returns the very next year. A shorter gap than the minimum is otherwise a caution. */
  nextYear: 'avoid' | 'caution';
}

/**
 * Default gaps (docs/research/02 §3). Groups without a rule need no fixed gap: the RHS lets salads,
 * sweetcorn and squash go "wherever convenient" as long as it is not the same place too often, and
 * leaves perennials out. The beet family's gap is our own reading: the RHS moves beetroot with the
 * roots, but it shares few soil diseases with them.
 */
export const rotationRules: Partial<Record<RotationGroup, RotationRule>> = {
  brassica: { minGapYears: 3, nextYear: 'avoid' },
  allium: { minGapYears: 3, nextYear: 'avoid' },
  solanaceae: { minGapYears: 3, nextYear: 'avoid' },
  umbellifer: { minGapYears: 3, nextYear: 'avoid' },
  legume: { minGapYears: 2, nextYear: 'caution' },
  chenopod: { minGapYears: 2, nextYear: 'caution' },
};

export interface RotationCandidate {
  crop: Crop;
  variety?: Variety;
  /** The harvest year, as `Planting.seasonYear`. */
  year: number;
  /** When it would go in the ground. Lets the check see a repeat within one year. */
  from?: ISODate | null;
  /** Bed-local. A crop in the other half of the bed counts for less. */
  region?: Shape;
}

export interface RotationCheck {
  level: RotationLevel;
  /** What decided the level; when it is ok, when the group last grew here, if it ever did. */
  reasons: Reason[];
  /** The latest earlier year with the same group. Null = not on record. */
  lastYear: number | null;
}

const levels = ['ok', 'caution', 'avoid'] as const;
const rank = (level: RotationLevel) => levels.indexOf(level);

/** The more serious of several levels. */
export function worstLevel(all: Iterable<RotationLevel>): RotationLevel {
  let worst: RotationLevel = 'ok';
  for (const level of all) if (rank(level) > rank(worst)) worst = level;
  return worst;
}

const eased = (level: RotationLevel): RotationLevel => (level === 'avoid' ? 'caution' : 'ok');

/** Plots of ground in one bed that barely touch. Soil still moves between them, so it only eases. */
function apart(a: Shape | undefined, b: Shape | undefined): boolean {
  return a !== undefined && b !== undefined && overlapFraction(a, b) < 0.1;
}

export const diseaseReason = (d: SoilDisease): Reason => ({
  kind: 'soil-disease',
  problemId: d.problemId,
  untilYear: d.persistsUntilYear,
});

export function rotationCheck(
  { crop, variety, year, from, region }: RotationCandidate,
  history: BedHistory,
  diseases: readonly SoilDisease[] = [],
): RotationCheck {
  const group = countsAs(crop);
  const rule = rotationRules[group];
  const earlier = history.filter((h) => h.year < year);
  const lastYear = earlier.find((h) => h.groups.includes(group))?.year ?? null;

  let level: RotationLevel = 'ok';
  let reason: Reason | null =
    rule && lastYear !== null
      ? { kind: 'rotation', group, lastYear, minGapYears: rule.minGapYears }
      : null;

  const raise = (to: RotationLevel, because: Reason) => {
    if (rank(to) > rank(level)) [level, reason] = [to, because];
  };

  if (rule) {
    const { minGapYears } = rule;
    const repeat = (lastYear: number): Reason => ({
      kind: 'rotation',
      group,
      lastYear,
      minGapYears,
    });
    const levelFor = (h: HistoryCrop, found: RotationLevel) =>
      apart(region, h.region) ? eased(found) : found;

    for (const past of earlier) {
      const gap = year - past.year;
      if (gap >= minGapYears) break;
      for (const h of past.crops.filter((c) => c.group === group)) {
        raise(levelFor(h, gap === 1 ? rule.nextYear : 'caution'), repeat(past.year));
      }
    }
    // Spring cabbage cleared in June and kale planted in July is a repeat too.
    for (const h of history.find((y) => y.year === year)?.crops ?? []) {
      if (h.group === group && from && h.to && h.to <= from) {
        raise(levelFor(h, 'caution'), repeat(year));
      }
    }
  } else if (group === 'flexible' || group === 'cucurbit') {
    const same = (h: HistoryCrop) =>
      crop.family === 'other' ? h.cropId === crop.id : h.family === crop.family;
    const grewIn = (y: number) => earlier.find((h) => h.year === y)?.crops.some(same) ?? false;
    if (grewIn(year - 1) && grewIn(year - 2)) {
      const name = crop.family === 'other' ? group : crop.family;
      raise('caution', { kind: 'rotation', group: name, lastYear: year - 1, minGapYears: 2 });
    }
  }

  const reasons: Reason[] = reason ? [reason] : [];
  for (const d of diseases) {
    const hosts = [group, crop.rotationGroup, crop.id];
    if (year < d.seenYear || year >= d.persistsUntilYear) continue;
    if (!d.affects.some((a) => hosts.includes(a))) continue;
    const resists = variety?.resistances?.includes(d.problemId) ?? false;
    const ruledOut = year < d.avoidUntilYear && !resists;
    const found = ruledOut ? 'avoid' : 'caution';
    if (rank(found) > rank(level)) level = found;
    reasons.unshift(diseaseReason(d));
  }
  return { level, reasons, lastYear };
}

/** The same check for a crop that is already planned or growing. Null if it has no bed or crop. */
export function checkPlanting(planting: Planting, ctx: RotationContext): RotationCheck | null {
  const crop = ctx.crops(planting.cropId);
  if (!crop || !planting.bedId) return null;
  const others = { ...ctx, plantings: ctx.plantings.filter((p) => p.id !== planting.id) };
  const { from } = groundSpan(planting, crop);
  const variety = crop.varieties.find((v) => v.id === planting.varietyId);
  return rotationCheck(
    {
      crop,
      year: planting.seasonYear,
      from,
      ...(variety ? { variety } : {}),
      ...(planting.region ? { region: planting.region } : {}),
    },
    bedHistory(planting.bedId, others, planting.seasonYear),
    soilDiseases(planting.bedId, ctx),
  );
}
