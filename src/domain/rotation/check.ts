/** Whether a crop should go in a bed in a given year. */
import { daysBetween, monthOf, yearOf } from '../dates';
import { overlapFraction } from '../geometry';
import type { Crop, ISODate, Planting, Reason, RotationGroup, Shape, Variety } from '../types';
import { groundSpan, growingSeason } from './ground';
import { countsAs, cropsOf } from './groups';
import {
  type BedHistory,
  bedHistory,
  type HistoryCrop,
  isSmallPatch,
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
  /**
   * When it would be in the ground. Without it, a repeat within one season goes unseen, and
   * broccoli for next spring is taken to be planted next year.
   */
  from?: ISODate | null;
  to?: ISODate | null;
  /** Bed-local. A crop in the other half of the bed counts for less. */
  region?: Shape;
}

export interface RotationCheck {
  level: RotationLevel;
  /** What decided the level; when it is ok, when the group last grew here, if it ever did. */
  reasons: Reason[];
  /**
   * Set when a small patch of the bed had its group. The rest of the bed is fine for it, so that is
   * worth a word but no warning, and counts for nothing else here.
   */
  smallPatch?: Reason[];
  /** The latest season before it with the same group, or family. Null = not on record. */
  lastYear: number | null;
  /** The growing season it would use. Pass it to `describeReasons` as `names.year`. */
  season: number;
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

/** Two pieces of ground in one bed that barely touch. */
export function apart(a: Shape | undefined, b: Shape | undefined): boolean {
  return a !== undefined && b !== undefined && overlapFraction(a, b) < 0.1;
}

/** It would mostly be on the very ground that the other one had. */
const isOnSameGround = (own: Shape | undefined, other: Shape | undefined): boolean =>
  own !== undefined && other !== undefined && overlapFraction(own, other) >= 0.5;

const ELSEWHERE = 'Only that patch had them, so another part of the bed is fine';

function patchWords(group: RotationGroup, year: number | null): Reason[] {
  const words = [
    `Only a small patch had ${cropsOf(group)} in ${year}, so the rest of the bed is fine`,
  ];
  if (group === 'umbellifer') {
    // https://www.rhs.org.uk/biodiversity/carrot-fly
    words.push(
      'Leave that patch out if you use insect netting, because carrot fly can come up under it',
    );
  }
  return words.map((text) => ({ kind: 'text', text }));
}

export const diseaseReason = (d: SoilDisease): Reason => ({
  kind: 'soil-disease',
  problemId: d.problemId,
  untilYear: d.persistsUntilYear,
});

/** A crop that stood this long before the next is as hard on the ground as last year's would be. */
const LONG_CROP_DAYS = 120;

export function rotationCheck(
  { crop, variety, year, from, to, region }: RotationCandidate,
  history: BedHistory,
  diseases: readonly SoilDisease[] = [],
): RotationCheck {
  const group = countsAs(crop);
  const rule = rotationRules[group];
  // A green manure sown after the summer's crop follows it, as next year's crop would.
  const season =
    crop.rotationGroup === 'green-manure' && from
      ? yearOf(from) + (monthOf(from) >= 7 ? 1 : 0)
      : growingSeason({ from: from ?? null, to }, year);

  let level: RotationLevel = 'ok';
  let reason: Reason | null = null;
  let lastYear: number | null = null;
  let patchIn: number | null = null;
  let isOnlyPatch = false;
  const raise = (to: RotationLevel, because: Reason, isPatch = false) => {
    if (rank(to) > rank(level)) [level, reason, isOnlyPatch] = [to, because, isPatch];
  };

  if (rule) {
    for (const past of history.filter((h) => h.year <= season)) {
      const gap = season - past.year;
      const kin = past.crops.filter((c) => c.group === group);
      const isSmall = isSmallPatch(kin);
      for (const h of kin) {
        // In the same season, it only comes first if it was over by then.
        const stood = gap === 0 ? daysBefore(h, season, from) : null;
        if (gap === 0 && stood === null) continue;
        if (isSmall && !isOnSameGround(region, h.region)) {
          if (gap < rule.minGapYears) patchIn ??= past.year;
          continue;
        }
        lastYear ??= past.year;
        const because: Reason = {
          kind: 'rotation',
          group,
          lastYear: past.year,
          minGapYears: rule.minGapYears,
        };
        reason ??= because;
        if (gap >= rule.minGapYears) continue;
        const isNext = gap === 1 || (stood ?? 0) >= LONG_CROP_DAYS;
        const found = isNext ? rule.nextYear : 'caution';
        // Soil still moves between two halves of a bed, so that only eases it.
        raise(apart(region, h.region) ? eased(found) : found, because, isSmall);
      }
    }
  } else {
    // Families differ within these groups: lettuce and sweetcorn are both flexible.
    const isKin = (h: HistoryCrop) =>
      crop.family === 'other' ? h.cropId === crop.id : h.family === crop.family;
    const past = history.filter((h) => h.year < season && h.crops.some(isKin));
    lastYear = past[0]?.year ?? null;
    // Peppers and aubergines can go anywhere, also after potatoes and tomatoes
    // (https://www.rhs.org.uk/vegetables/crop-rotation).
    const years = past.flatMap(({ year, crops }) => {
      const own = crops.filter((h) => isKin(h) && h.group === group);
      return own.length > 0 && !isSmallPatch(own) ? year : [];
    });
    const isMovable = group === 'flexible' || group === 'cucurbit';
    if (isMovable && years.includes(season - 1) && years.includes(season - 2)) {
      const name = crop.family === 'other' ? group : crop.family;
      raise('caution', { kind: 'rotation', group: name, lastYear: season - 1, minGapYears: 2 });
    }
  }

  const reasons: Reason[] = reason ? [reason] : [];
  if (isOnlyPatch) reasons.push({ kind: 'text', text: ELSEWHERE });
  for (const d of diseases) {
    const hosts = [group, crop.rotationGroup, crop.id];
    if (season < d.seenYear || season >= d.persistsUntilYear) continue;
    if (!d.affects.some((a) => hosts.includes(a))) continue;
    const resists = variety?.resistances?.includes(d.problemId) ?? false;
    const ruledOut = season < d.avoidUntilYear && !resists;
    const found = ruledOut ? 'avoid' : 'caution';
    if (rank(found) > rank(level)) level = found;
    reasons.unshift(diseaseReason(d));
  }
  const isWorthAWord = level === 'ok' && patchIn !== null;
  return {
    level,
    reasons,
    lastYear,
    season,
    ...(isWorthAWord && { smallPatch: patchWords(group, patchIn) }),
  };
}

/**
 * How long something in the same season stood before a crop. Null when it was not over by the day
 * the crop goes in, or nobody knows. A spring green manure is over by then even when the day it is
 * dug in, or the day the crop goes in, is not known.
 */
export function daysBefore(
  { from, to, greenManure }: HistoryCrop,
  season: number,
  goesIn?: ISODate | null,
): number | null {
  const day = goesIn ?? (greenManure ? `${season}-07-01` : null);
  if (!day || (from && from >= day)) return null;
  const isOver = to !== null && to <= day;
  if (!isOver && !greenManure) return null;
  return from ? daysBetween(from, isOver ? to : day) : 0;
}

/** The same check for a crop that is already planned or growing. Null if it has no bed or crop. */
export function checkPlanting(planting: Planting, ctx: RotationContext): RotationCheck | null {
  const crop = ctx.crops(planting.cropId);
  if (!crop || !planting.bedId) return null;
  const others = { ...ctx, plantings: ctx.plantings.filter((p) => p.id !== planting.id) };
  const variety = crop.varieties.find((v) => v.id === planting.varietyId);
  return rotationCheck(
    {
      crop,
      year: planting.seasonYear,
      ...groundSpan(planting, crop),
      ...(variety ? { variety } : {}),
      ...(planting.region ? { region: planting.region } : {}),
    },
    bedHistory(planting.bedId, others, planting.seasonYear),
    soilDiseases(planting.bedId, ctx),
  );
}
