/** How much water a planting wants on a day, and from how deep (research 03 §2.1 and §2.5). */
import { kcFallback } from '../../data/tables/kc-fallback';
import { addDays, daysBetween, onYear, yearOf } from '../dates';
import type { Crop, ISODate, Planting } from '../types';

export type CropLookup = (cropId: string) => Crop | undefined;

export interface GroundSpell {
  /** Null when it was already growing before anything was logged. */
  from: ISODate | null;
  /** The day it was gone. Null while it still stands. */
  to: ISODate | null;
}

/**
 * When a planting was really in the ground, from what was logged. A plan that nobody has marked as
 * done is not a crop yet, so it asks for no water. A planting with neither plan nor dates is one
 * that was growing before the app knew about it.
 */
export function groundSpell(planting: Planting, crop: Crop | undefined): GroundSpell | null {
  const { actual, plan } = planting;
  const gone =
    actual.clear ?? (crop?.lifecycle === 'perennial' ? undefined : actual.lastHarvest) ?? null;
  if (planting.failed && !gone) return null;

  const start = actual.plantOut ?? actual.sowDirect;
  if (start) return { from: start, to: gone };
  const isGrowing = actual.firstHarvest ?? actual.lastHarvest ?? actual.clear;
  const isPlanned = plan.plantOut ?? plan.sowDirect ?? plan.sowIndoors ?? actual.sowIndoors;
  if (isPlanned && !isGrowing) return null;
  return { from: null, to: gone };
}

export function isInGround(spell: GroundSpell, date: ISODate): boolean {
  return (spell.from === null || spell.from <= date) && (spell.to === null || date < spell.to);
}

export interface Demand {
  /** Crop coefficient: water use as a multiple of reference evapotranspiration. */
  kc: number;
  /** Share of the ground shaded by leaves. */
  canopy: number;
  rootCm: number;
  /** Share of the water in reach that can go before growth suffers. */
  depletionP: number;
  /** Newly sown or planted out, and living in the top few centimetres. */
  young: 'sown' | 'planted' | null;
  /** The part of the crop's life when running dry costs most. */
  criticalStage: string | null;
}

export const FIRST_ROOTS_CM = 10;
const YOUNG_DAYS = 14;
const FULL_CANOPY = 0.9;
/** Perennials wake up about now. */
const SPRING = '03-15';

export function cropDemand(
  planting: Planting,
  crop: Crop | undefined,
  spell: GroundSpell,
  date: ISODate,
): Demand {
  const water = crop?.water ?? kcFallback.flexible;
  const age = spell.from === null ? Number.POSITIVE_INFINITY : daysBetween(spell.from, date);
  const stages = stageDays(planting, water.stageDays, spell);
  const [initial, development, mid] = stages;

  // An annual that was here before the app is taken to be full grown.
  const grown = age === Number.POSITIVE_INFINITY ? initial + development : age;
  let { kc, canopy, stage } = along(grown, stages, water.kc);
  if (crop?.lifecycle === 'perennial') {
    const season = along(daysSinceSpring(date), water.stageDays, water.kc);
    const total = water.stageDays.reduce((a, b) => a + b, 0);
    const dormant = daysSinceSpring(date) >= total;
    const now = dormant
      ? { kc: Math.min(...water.kc), canopy: 0.2, stage: 'late' as const }
      : season;
    if (age === Number.POSITIVE_INFINITY || now.kc < kc) ({ kc, canopy, stage } = now);
  }

  const rooted = Math.min(1, age / Math.max(1, initial + development));
  const fromSurface =
    planting.methodId === 'direct-sow' ||
    planting.methodId === 'indoor-sow' ||
    planting.methodId === 'plants';
  const isMid = stage === 'mid' && age < initial + development + mid;
  return {
    kc,
    canopy,
    rootCm:
      FIRST_ROOTS_CM + (Math.max(FIRST_ROOTS_CM, water.rootDepthCm) - FIRST_ROOTS_CM) * rooted,
    depletionP: water.depletionP,
    young: age < YOUNG_DAYS && fromSurface ? (planting.actual.plantOut ? 'planted' : 'sown') : null,
    criticalStage: isMid ? (water.criticalStages[0] ?? null) : null,
  };
}

type StageDays = Crop['water']['stageDays'];

/** Stretches the crop's usual stages to the time this planting is planned to stand. */
function stageDays(planting: Planting, usual: StageDays, spell: GroundSpell): StageDays {
  const end = spell.to ?? planting.plan.clear?.from ?? planting.plan.lastHarvest?.to;
  if (!spell.from || !end) return usual;
  const total = usual.reduce((a, b) => a + b, 0);
  const planned = daysBetween(spell.from, end);
  if (planned >= total) return [usual[0], usual[1], usual[2] + planned - total, usual[3]];
  // Cleared early by the user: the crop still grew at its usual pace until then.
  if (spell.to || planned <= 0) return usual;
  const squeeze = planned / total;
  return [usual[0] * squeeze, usual[1] * squeeze, usual[2] * squeeze, usual[3] * squeeze];
}

function along(age: number, [initial, development, mid, late]: StageDays, kc: Crop['water']['kc']) {
  if (age < initial) return { kc: kc[0], canopy: 0.1, stage: 'initial' as const };
  if (age < initial + development) {
    const t = (age - initial) / development;
    return {
      kc: kc[0] + (kc[1] - kc[0]) * t,
      canopy: 0.1 + (FULL_CANOPY - 0.1) * t,
      stage: 'development' as const,
    };
  }
  if (age < initial + development + mid || age === Number.POSITIVE_INFINITY) {
    return { kc: kc[1], canopy: FULL_CANOPY, stage: 'mid' as const };
  }
  const t = Math.min(1, (age - initial - development - mid) / Math.max(1, late));
  return { kc: kc[1] + (kc[2] - kc[1]) * t, canopy: FULL_CANOPY - 0.2 * t, stage: 'late' as const };
}

function daysSinceSpring(date: ISODate): number {
  const thisYear = onYear(SPRING, yearOf(date));
  const spring = thisYear <= date ? thisYear : onYear(SPRING, yearOf(addDays(thisYear, -365)));
  return daysBetween(spring, date);
}
