/**
 * Whether a crop should go in a bed in a given year. A family that comes back is never ruled out: the
 * case for a gap in small mixed beds is thin, and only a disease that was logged makes it strict
 * (03 §5.6).
 */
import { daysBetween, monthOf, yearOf } from '../dates';
import { overlapFraction } from '../geometry';
import type { Crop, ISODate, Planting, Reason, RotationGroup, Shape, Variety } from '../types';
import { groundSpan, growingSeason } from './ground';
import { countsAs, cropsOf } from './groups';
import {
  type BedHistory,
  bedHistory,
  type HistoryCrop,
  isMain,
  type RotationContext,
  type SoilDisease,
  shareOf,
  shareOn,
  soilDiseases,
} from './history';

export type RotationLevel = 'ok' | 'caution' | 'avoid';

export interface RotationRule {
  /** The group may come back this many years after it last grew: 3 allows 2024 then 2027. */
  minGapYears: number;
  /** What a repeat in the very next year counts for in a plan, from 0 to 1. Less as time goes on. */
  weight: number;
}

/**
 * Default gaps (docs/research/02 §3). Groups without a rule need no fixed gap: the RHS lets salads,
 * sweetcorn and squash go "wherever convenient" as long as it is not the same place too often, and
 * leaves perennials out. The beet family's gap is our own reading: the RHS moves beetroot with the
 * roots, but it shares few soil diseases with them.
 */
export const rotationRules: Partial<Record<RotationGroup, RotationRule>> = {
  brassica: { minGapYears: 3, weight: 1 },
  allium: { minGapYears: 3, weight: 1 },
  solanaceae: { minGapYears: 3, weight: 1 },
  umbellifer: { minGapYears: 3, weight: 1 },
  legume: { minGapYears: 2, weight: 0.5 },
  chenopod: { minGapYears: 2, weight: 0.5 },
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
  /** What decided the level; when it is ok and there is no `note`, when the group last grew here. */
  reasons: Reason[];
  /** Set when its group was here too lately, but was no main crop. Worth a word, and no warning. */
  note?: Reason[];
  /**
   * How much of a repeat it is, from 0 for none to 1 for a family that had the whole bed the year
   * before. The advice is mild, and this is what makes a plan rotate all the same.
   */
  repeat: number;
  /** The latest season before it with the same group, or family. Null = not on record. */
  lastYear: number | null;
  /** Others of its group, or family, are in the bed that season, or are still to come in it. */
  hasCompany: boolean;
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

/** Its group had less of the bed, or of this ground, than a main crop has. */
function noteWords(
  group: RotationGroup,
  { year, share, inBed, isBeside, isOnlyPart }: Repeat,
): Reason[] {
  const crops = cropsOf(group);
  const minor = isMain(inBed)
    ? `Some of this ground had ${crops} in ${year}`
    : `The bed had ${crops} in ${year}, but not as a main crop`;
  const words = [
    isBeside
      ? `Another part of the bed had ${crops} in ${year}, so this part is fine`
      : share < LITTLE
        ? `${minor}, so this is fine`
        : `${minor}. It can go in, though another spot is a little better`,
  ];
  if (group === 'umbellifer' && isOnlyPart) {
    // https://www.rhs.org.uk/biodiversity/carrot-fly
    words.push(
      'Leave that part out if you use insect netting, because carrot fly can come up under it',
    );
  }
  return words.map((text) => ({ kind: 'text', text }));
}

/** Less than this is not worth looking for another spot. */
const LITTLE = 0.25;
/** Two pieces of ground that share less than this barely touch. */
const TOUCHING = 0.1;

/** Two pieces of ground in one bed that barely touch. */
export function apart(a: Shape | undefined, b: Shape | undefined): boolean {
  return a !== undefined && b !== undefined && overlapFraction(a, b) < TOUCHING;
}

/** What to call a check that is not ok. */
export const REPEATED = 'Its family was here lately';
export const rotationTitle = (reasons: readonly Reason[]): string =>
  reasons.some(({ kind }) => kind === 'soil-disease') ? 'Disease in the soil' : REPEATED;

/** What a check counts for where beds are compared: `avoid` for a disease, up to 1 for a repeat. */
export const costOfRepeat = (
  { level, repeat }: Pick<RotationCheck, 'level' | 'repeat'>,
  avoid: number,
): number => (level === 'avoid' ? avoid : Math.max(level === 'caution' ? 0.4 : 0, repeat));

export const diseaseReason = (d: SoilDisease): Reason => ({
  kind: 'soil-disease',
  problemId: d.problemId,
  untilYear: d.persistsUntilYear,
});

/** A crop that stood this long before the next is as hard on the ground as last year's would be. */
const LONG_CROP_DAYS = 120;
/** Soil still moves between two parts of a bed, so what the rest of it had counts for this much. */
const REST_OF_BED = 0.5;

/** A season in which a group was in a bed before. */
export interface Repeat {
  year: number;
  /** How much of the bed it had, or of the ground that the new crop is for, from 0 to 1. */
  share: number;
  /** How much of the whole bed it had. */
  inBed: number;
  /** All of it was on other ground than the new crop is for. */
  isBeside: boolean;
  /** It was in a part of the bed that is known, and the new crop is not for that part. */
  isOnlyPart: boolean;
  /** Sooner than the rule says. */
  isSoon: boolean;
  /** As `RotationCheck.repeat`. */
  strength: number;
}

/** When a group was in a bed before a season, the newest first. */
export function repeatsOf(
  group: RotationGroup,
  history: BedHistory,
  { season, from, region }: { season: number; from?: ISODate | null; region?: Shape | undefined },
): Repeat[] {
  const rule = rotationRules[group];
  if (!rule) return [];
  return history.flatMap(({ year, crops }): Repeat | [] => {
    const gap = season - year;
    if (gap < 0) return [];
    let isLong = false;
    const kin = crops.filter((h) => {
      if (h.group !== group) return false;
      if (gap > 0) return true;
      // In the same season, it only comes first if it was over by then.
      const stood = daysBefore(h, season, from);
      if (stood !== null && stood >= LONG_CROP_DAYS) isLong = true;
      return stood !== null;
    });
    if (kin.length === 0) return [];
    const inBed = shareOf(kin);
    const share = region ? shareOn(region, kin) : inBed;
    const isSoon = gap < rule.minGapYears;
    const recency = gap === 1 || isLong ? 1 : 0.5;
    const strength = isSoon ? rule.weight * recency * Math.max(share, inBed * REST_OF_BED) : 0;
    const isBeside =
      region !== undefined && kin.every((h) => apart(region, h.region) && apart(h.region, region));
    const isDrawn = kin.every((h) => h.region !== undefined && (h.share ?? 1) < 1);
    const isOnlyPart = isBeside || (region === undefined && isDrawn);
    return { year, share, inBed, isBeside, isOnlyPart, isSoon, strength };
  });
}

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
  let note: Reason[] | undefined;
  let repeat = 0;

  if (rule) {
    const repeats = repeatsOf(group, history, { season, from: from ?? null, region });
    const main = repeats.find(({ isSoon, share }) => isSoon && isMain(share));
    const [latest] = repeats;
    lastYear = latest?.year ?? null;
    repeat = Math.max(0, ...repeats.map(({ strength }) => strength));
    const said = main ?? latest;
    if (main) level = 'caution';
    if (latest?.isSoon && !main) note = noteWords(group, latest);
    else if (said) {
      reason = { kind: 'rotation', group, lastYear: said.year, minGapYears: rule.minGapYears };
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
      return isMain(shareOf(own)) ? year : [];
    });
    const isMovable = group === 'flexible' || group === 'cucurbit';
    if (isMovable && years.includes(season - 1) && years.includes(season - 2)) {
      const name = crop.family === 'other' ? group : crop.family;
      level = 'caution';
      reason = { kind: 'rotation', group: name, lastYear: season - 1, minGapYears: 2 };
      repeat = 0.5;
    }
  }

  const isLike = (h: HistoryCrop) =>
    rule
      ? h.group === group
      : crop.family === 'other'
        ? h.cropId === crop.id
        : h.family === crop.family;
  const hasCompany = history.some(
    (h) =>
      h.year === season &&
      h.crops.some((c) => isLike(c) && !c.failed && daysBefore(c, season, from) === null),
  );

  const reasons: Reason[] = reason ? [reason] : [];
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
  return {
    level,
    reasons,
    lastYear,
    hasCompany,
    season,
    repeat,
    ...(level === 'ok' && note && { note }),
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
