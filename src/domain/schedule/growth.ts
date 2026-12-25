/** How big and how far on a crop is on a day, for drawing it. */
import { addDays, daysBetween, inYearlyWindow, monthOf } from '../dates';
import type { ISODate } from '../types';
import { isPerennial, isPlantedDormant, perennialSeasons, transplantAgeDays } from './crop';
import { expectationOf, groundPeriod, type ScheduleContext, type Scheduled } from './reflow';

/** 0 seed, 1 seedling, 2 juvenile, 3 mature, 4 cropping (02 §5.2). */
export type GrowthStage = 0 | 1 | 2 | 3 | 4;

export interface Growth {
  stage: GrowthStage;
  /** From 0 at sowing to 1 at first harvest. */
  progress: number;
  /** How wide one plant is, in centimetres. */
  sizeCm: number;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * The crop as it stands in its bed on a day, or null when it is not in the ground then. Past and
 * future days work the same way, so the season scrubber can ask about any of them.
 */
export function growthOn(planting: Scheduled, date: ISODate, ctx: ScheduleContext): Growth | null {
  const ground = groundPeriod(planting, ctx);
  if (!ground) return null;
  if (ground.from !== null && date < ground.from) return null;
  if (ground.until !== null && date >= ground.until) return null;

  const { crop } = ctx;
  const e = expectationOf(planting, ctx);
  if (isPerennial(crop)) {
    return perennialGrowth(date, ground.from, e.get('firstHarvest')?.expected.from ?? null, ctx);
  }
  const life = lifeOf(planting, ctx);
  if (!life) return grown(crop.spreadCm);
  const { sown, ready } = life;
  const progress = Math.max(
    0,
    Math.min(1, daysBetween(sown, date) / Math.max(1, daysBetween(sown, ready))),
  );
  // What was planted out has leaves already.
  const least: GrowthStage = e.get('plantOut') && !isPlantedDormant(planting.methodId) ? 1 : 0;
  const stage = Math.max(least, stageAt(progress)) as GrowthStage;
  return { stage, progress, sizeCm: crop.spreadCm * (0.08 + 0.92 * smooth(progress)) };
}

/** The day on which a crop is so far on, from 0 at sowing to 1 at first harvest. */
export function dayOfGrowth(
  planting: Scheduled,
  progress: number,
  ctx: ScheduleContext,
): ISODate | null {
  const life = isPerennial(ctx.crop) ? null : lifeOf(planting, ctx);
  return life && addDays(life.sown, Math.round(daysBetween(life.sown, life.ready) * progress));
}

/** From when it was sown to the middle of its first harvest. Null when nobody knows. */
function lifeOf(
  planting: Scheduled,
  ctx: ScheduleContext,
): { sown: ISODate; ready: ISODate } | null {
  const e = expectationOf(planting, ctx);
  const ground = groundPeriod(planting, ctx);
  const sown =
    e.get('sowIndoors')?.expected.from ??
    e.get('sowDirect')?.expected.from ??
    (ground?.from ? addDays(ground.from, -bornBefore(planting, ctx)) : null);
  const harvest = (e.get('firstHarvest') ?? e.get('clear'))?.expected;
  if (!sown || !harvest) return null;
  return { sown, ready: addDays(harvest.from, daysBetween(harvest.from, harvest.to) / 2) };
}

const grown = (sizeCm: number): Growth => ({ stage: 3, progress: 0.9, sizeCm });

function stageAt(progress: number): GrowthStage {
  if (progress < 0.1) return 0;
  if (progress < 0.3) return 1;
  if (progress < 0.6) return 2;
  return progress < 1 ? 3 : 4;
}

/** Bought plants were sown some weeks before they were planted. */
function bornBefore(planting: Scheduled, { crop }: ScheduleContext): number {
  return isPlantedDormant(planting.methodId) ? 0 : transplantAgeDays(crop);
}

function perennialGrowth(
  date: ISODate,
  planted: ISODate | null,
  firstHarvest: ISODate | null,
  { crop, variety }: ScheduleContext,
): Growth {
  const years = crop.perennial?.yearsToFirstHarvest ?? 1;
  const settling = Math.max(1, years) * 365;
  const age = planted ? Math.min(1, daysBetween(planted, date) / settling) : 1;
  const sizeCm = crop.spreadCm * (0.35 + 0.65 * age);
  const month = monthOf(date);
  const seasons = perennialSeasons(crop, variety);
  const hasSettled = firstHarvest === null ? age === 1 : date >= firstHarvest;
  const isCropping = hasSettled && seasons.some((w) => inYearlyWindow(date, w));
  // What is picked from April, such as asparagus, has only just come up when that begins.
  const isEarly = seasons.some(([from]) => from.startsWith('04') && date.slice(5) < from);
  let stage: GrowthStage = 3;
  if (isCropping) stage = 4;
  else if (month >= 11 || month <= 2) stage = 1;
  else if (month === 3 || (month === 4 && isEarly)) stage = 2;
  return { stage, progress: age, sizeCm };
}
