/** How much water a planting wants on a day, and from how deep (research 03 §2.1 and §2.5). */
import { settlingYears } from '../../data/tables/dry-spells';
import { kcFallback } from '../../data/tables/kc-fallback';
import { addDays, daysBetween, onYear, yearOf } from '../dates';
import { careDay, expectationOf } from '../schedule';
import type { Crop, ISODate, Planting } from '../types';
import type { Patch } from './patches';
import { priorityOf, type WaterPriority } from './priority';
import { expectedOf, type Standing, seasonPart, varietyOf } from './season';

export type CropLookup = (cropId: string) => Crop | undefined;

export interface GroundSpell {
  /** Null when it was already growing before anything was logged. */
  from: ISODate | null;
  /** The day it was gone. Null while it still stands. */
  to: ISODate | null;
}

const LEAST_STAY_DAYS = 70;

/** The day by which a crop that nobody has cleared must have been over, once that is long ago. */
function longOver(
  planting: Planting,
  crop: Crop | undefined,
  today: ISODate,
  standing: Standing,
): ISODate | null {
  const start = planting.actual.plantOut ?? planting.actual.sowDirect;
  // This is asked of every planting on every bed. No crop is over as soon as this.
  if (!crop || crop.lifecycle === 'perennial' || !start) return null;
  if (daysBetween(start, today) < LEAST_STAY_DAYS) return null;
  return expectedOf(planting, crop, today, standing).gone;
}

/**
 * When a planting was really in the ground, from what was logged. A plan that nobody has marked as
 * done is not a crop yet, so it asks for no water. A planting with neither plan nor dates is one
 * that was growing before the app knew about it. One whose season ended long ago is gone by now.
 */
export function groundSpell(
  planting: Planting,
  crop: Crop | undefined,
  today: ISODate,
  standing: Standing = {},
): GroundSpell | null {
  const { actual, plan } = planting;
  const gone =
    actual.clear ??
    (crop?.lifecycle === 'perennial' ? undefined : actual.lastHarvest) ??
    longOver(planting, crop, today, standing);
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
  /** Set while it is best left dry, however dry that is. */
  leaveDry: LeaveDry | null;
  /** Its place when there is not enough water for all. */
  priority: WaterPriority;
  /**
   * How far it can do without, for a crop that comes last. It grows from 0 on the day on which it
   * has settled in to 1 a month later.
   */
  patience: number;
  /**
   * The share of its ground to pour on. It grows with the roots, from a ring round each small plant,
   * or a strip along its row, to all of it.
   */
  wetted: number;
}

/** Seed potatoes before their shoots are up, bulbs that are ripening, and what is only to be cleared. */
export type LeaveDry = 'sprouting' | 'ripening' | 'over';

export const FIRST_ROOTS_CM = 10;
const YOUNG_DAYS = 14;
const FULL_CANOPY = 0.9;
/** A crop that can do without takes this long to get there. An estimate of our own. */
const WEANING_DAYS = 28;
/** These go in with their own reserves, or deep enough not to mind a dry crust. */
const SET_DEEP: ReadonlySet<Planting['methodId']> = new Set([
  'sets',
  'autumn-sets',
  'tubers',
  'crowns',
  'bare-root',
]);
/** Perennials wake up about now. */
const SPRING = '03-15';
/** Seed potatoes live on their own reserves until their shoots are up, which takes about this long. */
const TUBERS_UP_DAYS = 21;
/** The job in a crop file that says when bulbs are left to ripen off. */
const STOP_WATERING = 'Stop watering';

export function cropDemand(
  { planting, crop, spell, ripensFrom, isOverOn, dryLife, daysToShow, leastWetted }: Patch,
  date: ISODate,
): Demand {
  const water = crop?.water ?? kcFallback.flexible;
  const age = spell.from === null ? Number.POSITIVE_INFINITY : daysBetween(spell.from, date);
  const isPerennial = crop?.lifecycle === 'perennial';
  const stages = isPerennial ? water.stageDays : stageDays(planting, water.stageDays, spell);
  const fullGrown = stages[0] + stages[1];

  // An annual that was here before the app is taken to be full grown. So is an old perennial.
  let now = along(
    isPerennial || spell.from === null ? Math.min(age, fullGrown) : age,
    stages,
    water.kc,
  );
  if (isPerennial) {
    // The season sets the pace. A new plant is held back by its size as well.
    const season = inSeason(date, water);
    if (season.kc <= now.kc) now = season;
  }

  const isNew = age < Math.max(YOUNG_DAYS, daysToShow) && !SET_DEEP.has(planting.methodId);
  const young = !isNew ? null : planting.actual.plantOut ? 'planted' : 'sown';
  const settlesIn = isPerennial
    ? settlingYears(crop) * 365
    : daysToShow + Math.max(YOUNG_DAYS, stages[0]);
  const priority = priorityOf(dryLife, date, { young, hasSettled: age >= settlesIn });
  /** How far its roots have come, down and to the sides. */
  const rooted = Math.min(1, age / Math.max(1, fullGrown));
  return {
    kc: now.kc,
    canopy: now.canopy,
    rootCm:
      FIRST_ROOTS_CM + (Math.max(FIRST_ROOTS_CM, water.rootDepthCm) - FIRST_ROOTS_CM) * rooted,
    depletionP: water.depletionP,
    young,
    leaveDry:
      planting.methodId === 'tubers' && age < TUBERS_UP_DAYS
        ? 'sprouting'
        : ripensFrom !== null && date >= ripensFrom
          ? 'ripening'
          : isOverOn(date)
            ? 'over'
            : null,
    priority,
    patience: priority.rank === 'last' ? Math.min(1, (age - settlesIn) / WEANING_DAYS) : 0,
    wetted: leastWetted + (1 - leastWetted) * rooted,
  };
}

/**
 * Onions and the like store better if they are not watered in their last weeks. This is the day on
 * which the job of that name says so. Null for a crop without one.
 */
export function ripeningDay(
  planting: Planting,
  crop: Crop | undefined,
  today: ISODate,
): ISODate | null {
  const job = crop?.care.find((c) => c.name === STOP_WATERING);
  if (!crop || !job) return null;
  return careDay(
    expectationOf(planting, { crop, variety: varietyOf(planting, crop), today }),
    crop,
    job,
  );
}

/**
 * Tells of any day whether nothing is left to come of a crop that nobody has cleared yet. What was
 * picked in the past week is not over, nor is chard that is cut again in spring.
 */
export function overLife(
  planting: Planting,
  crop: Crop | undefined,
  today: ISODate,
  standing: Standing,
): (date: ISODate) => boolean {
  if (!crop || crop.lifecycle === 'perennial') return () => false;
  const { again, get } = expectedOf(planting, crop, today, standing);
  // Green manure and the like are not picked, so their season says nothing.
  if (!get('firstHarvest')) return () => false;
  const during = seasonPart({}, planting, crop, today, standing);
  return (date) => during(date) === 'no' && !(again && date <= again.to);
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

type Growth = Pick<Demand, 'kc' | 'canopy'>;

function along(
  age: number,
  [initial, development, mid, late]: StageDays,
  kc: Crop['water']['kc'],
): Growth {
  if (age < initial) return { kc: kc[0], canopy: 0.1 };
  if (age < initial + development) {
    const t = (age - initial) / development;
    return { kc: kc[0] + (kc[1] - kc[0]) * t, canopy: 0.1 + (FULL_CANOPY - 0.1) * t };
  }
  if (age < initial + development + mid) return { kc: kc[1], canopy: FULL_CANOPY };
  const t = Math.min(1, (age - initial - development - mid) / Math.max(1, late));
  return { kc: kc[1] + (kc[2] - kc[1]) * t, canopy: FULL_CANOPY - 0.2 * t };
}

/** A perennial's year: waking in spring, full leaf in summer, resting in winter. */
function inSeason(date: ISODate, water: Crop['water']): Growth {
  const day = daysSinceSpring(date);
  if (day < water.stageDays.reduce((a, b) => a + b, 0))
    return along(day, water.stageDays, water.kc);
  return { kc: Math.min(...water.kc), canopy: 0.2 };
}

function daysSinceSpring(date: ISODate): number {
  const thisYear = onYear(SPRING, yearOf(date));
  const spring = thisYear <= date ? thisYear : onYear(SPRING, yearOf(addDays(thisYear, -365)));
  return daysBetween(spring, date);
}
