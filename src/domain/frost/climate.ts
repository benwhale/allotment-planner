/** Turns a long daily history into the few numbers per place that planning needs. */
import { dayOfYear, monthOf, onYear, yearOf } from '../dates';
import type { ClimateStats, ISODate } from '../types';
import { percentile } from './percentile';

export interface DailyClimate {
  date: ISODate;
  tMinC: number;
  tMaxC?: number;
  rainMm?: number;
  et0Mm?: number;
}

/** Air frost, measured 1.25 to 2 m above the ground. */
export const AIR_FROST_C = 0;
/** At this air temperature the grass is usually frosty on a clear, still night. */
export const GRASS_FROST_C = 2;

/** A year with fewer days than this would give a frost date that is only a gap in the data. */
const DAYS_FOR_A_FULL_YEAR = 350;
const DAYS_IN_MONTH = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Day of a 365-day year, so that leap years do not shift dates after February. */
export function commonDay(date: ISODate): number {
  return dayOfYear(onYear(date.slice(5), 2001));
}

/**
 * For each year: the last day up to 31 July and the first day from 1 August with a frost, by
 * day of a 365-day year (research 03 §4.1).
 */
export function climateStats(
  key: string,
  daily: readonly DailyClimate[],
  computedAt: number,
): ClimateStats {
  const byYear = new Map<number, DailyClimate[]>();
  for (const day of daily) {
    const year = byYear.get(yearOf(day.date));
    if (year) year.push(day);
    else byYear.set(yearOf(day.date), [day]);
  }
  const years = [...byYear.entries()]
    .filter(([, days]) => days.length >= DAYS_FOR_A_FULL_YEAR)
    .sort(([a], [b]) => a - b)
    .map(([, days]) => days);

  const lastBefore = (days: DailyClimate[], thresholdC: number) => {
    const frosts = days.filter((d) => monthOf(d.date) <= 7 && d.tMinC <= thresholdC);
    return frosts.length ? Math.max(...frosts.map((d) => commonDay(d.date))) : null;
  };
  const firstAfter = (days: DailyClimate[], thresholdC: number) => {
    const frosts = days.filter((d) => monthOf(d.date) >= 8 && d.tMinC <= thresholdC);
    return frosts.length ? Math.min(...frosts.map((d) => commonDay(d.date))) : null;
  };

  const normals = monthlyNormals(years);
  return {
    key,
    computedAt,
    years: years.length,
    lastFrostDoy: years.map((days) => lastBefore(days, AIR_FROST_C)),
    firstFrostDoy: years.map((days) => firstAfter(days, AIR_FROST_C)),
    lastGrassFrostDoy: years.map((days) => lastBefore(days, GRASS_FROST_C)),
    ...(normals ? { normals } : {}),
  };
}

type Measured = 'tMinC' | 'tMaxC' | 'rainMm' | 'et0Mm';

/** The mean of what was measured in each month, January first. Not a number where nothing was. */
function monthlyMeans(daily: readonly DailyClimate[], field: Measured): number[] {
  const sum = new Array<number>(12).fill(0);
  const count = new Array<number>(12).fill(0);
  for (const day of daily) {
    const value = day[field];
    if (value === undefined) continue;
    const month = monthOf(day.date) - 1;
    sum[month] = (sum[month] ?? 0) + value;
    count[month] = (count[month] ?? 0) + 1;
  }
  return sum.map((total, m) => (count[m] ? total / count[m] : Number.NaN));
}

function monthlyNormals(years: readonly DailyClimate[][]): ClimateStats['normals'] | undefined {
  const daily = years.flat();
  const total = (means: number[]) => means.map((m, i) => m * (DAYS_IN_MONTH[i] ?? 30));
  const round = (values: number[]) => values.map((v) => Math.round(v * 10) / 10);
  const [tMinC, tMaxC] = [monthlyMeans(daily, 'tMinC'), monthlyMeans(daily, 'tMaxC')];

  const usual = tMinC.map((min, m) => (min + (tMaxC[m] as number)) / 2);
  const eachYear = years.map((days) => {
    const [min, max] = [monthlyMeans(days, 'tMinC'), monthlyMeans(days, 'tMaxC')];
    return min.map((value, m) => (value + (max[m] as number)) / 2);
  });
  /** How far each month is from usual in the year at this place in the ranking, from 0 to 1. */
  const yearAt = (share: number) =>
    usual.map(
      (mean, m) =>
        percentile(
          eachYear.map((year) => year[m] as number),
          share,
        ) - mean,
    );

  const normals = {
    tMinC: round(tMinC),
    tMaxC: round(tMaxC),
    rainMm: round(total(monthlyMeans(daily, 'rainMm'))),
    et0Mm: round(total(monthlyMeans(daily, 'et0Mm'))),
    coolC: round(yearAt(0.25)),
    warmC: round(yearAt(0.75)),
  };
  return Object.values(normals).flat().every(Number.isFinite) ? normals : undefined;
}
