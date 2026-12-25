/** From when a crop needs the light, or the ground between its rows, for itself. */
import { MEAN_TEMP_C } from '../../data/tables/warmth';
import { addDays, inYearlyWindow, monthOf, onYear, yearOf } from '../dates';
import { dayOfGrowth, groundPeriod, isPerennial } from '../schedule';
import { later } from '../schedule/anchors';
import type { Crop, ISODate, MonthDay } from '../types';
import type { Grower } from './grower';

/** Crops from this height on take the light before they take the room. */
const SHADES_FROM_CM = 120;
/** How far on one is when it starts to shade what stands below it, from 0 at sowing to 1 at harvest. */
const SHADING = 0.6;
/** Tall perennials are in full leaf from about June until autumn. */
const IN_LEAF: readonly [MonthDay, MonthDay] = ['06-01', '10-31'];
/** New perennials leave room round them until the next spring. */
const SPREADS_FROM: MonthDay = '04-01';

export const isTall = (crop: Pick<Crop, 'height'>): boolean => crop.height.cm >= SHADES_FROM_CM;

/**
 * The first day from `date` on that a crop takes the light, if it is tall, or else the ground between
 * its rows. One that was there before the app was used takes it already.
 */
export function needsRoomFrom(host: Grower, date: ISODate): ISODate {
  const { planting, ctx } = host;
  const from = groundPeriod(planting, ctx)?.from ?? null;
  if (isPerennial(ctx.crop)) return isTall(ctx.crop) ? inLeafFrom(date) : spreadsFrom(from, date);
  const day = isTall(ctx.crop)
    ? dayOfGrowth(planting, SHADING, ctx)
    : from && closesFrom(ctx.crop, from);
  return day ? later(day, date) : date;
}

function inLeafFrom(date: ISODate): ISODate {
  if (inYearlyWindow(date, IN_LEAF)) return date;
  const summer = onYear(IN_LEAF[0], yearOf(date));
  return summer > date ? summer : onYear(IN_LEAF[0], yearOf(date) + 1);
}

const spreadsFrom = (planted: ISODate | null, date: ISODate): ISODate =>
  planted ? later(date, onYear(SPREADS_FROM, yearOf(planted) + 1)) : date;

/** The day on which the leaves of a low crop have nearly closed over its rows. */
function closesFrom({ water }: Crop, planted: ISODate): ISODate {
  const [settling, growing] = water.stageDays;
  return afterWarmDays(planted, settling + (growing * 2) / 3);
}

/** The stage lengths of the crop files are for days as warm as this, and leaves stop growing at 5 °C. */
const WARM_DAY_C = 15;
const NO_GROWTH_C = 5;

/** A day in April does about a third as much for a crop as a warm one, and in winter nothing does. */
function afterWarmDays(from: ISODate, warmDays: number): ISODate {
  let date = from;
  for (let left = warmDays; left > 0; date = addDays(date, 1)) {
    const mean = MEAN_TEMP_C[monthOf(date) - 1] ?? 0;
    left -= Math.max(0, mean - NO_GROWTH_C) / (WARM_DAY_C - NO_GROWTH_C);
  }
  return date;
}
