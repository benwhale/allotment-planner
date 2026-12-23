/** Questions about rain, past and coming, that several screens and engines ask. */
import { addDays, daysBetween } from '../dates';
import type { ISODate, WeatherDay } from '../types';

/** A moment on the plot: the caller supplies the clock. */
export interface PlotTime {
  date: ISODate;
  /** 0 to 23. */
  hour: number;
}

/** Less than this in a day wets leaves, not roots (research 03 §2.2). */
export const USEFUL_RAIN_MM = 2;
/** Less than this in an hour is not worth a coat. */
const NOTICEABLE_MM_PER_HOUR = 0.2;

/** A day's rain, from the forecast or from `water.buildTimeline`, which knows the rain gauge. */
export type RainDay = Pick<WeatherDay, 'date' | 'rainMm'>;

/** Total rain from one date to another, both included. */
export function rainBetween(days: readonly RainDay[], from: ISODate, to: ISODate): number {
  const total = days
    .filter((d) => d.date >= from && d.date <= to)
    .reduce((sum, d) => sum + d.rainMm, 0);
  return Math.round(total * 10) / 10;
}

/** The latest day before today with useful rain, or null when none is on record. */
export function lastUsefulRain(
  days: readonly RainDay[],
  today: ISODate,
  minMm = USEFUL_RAIN_MM,
): { date: ISODate; mm: number; daysAgo: number } | null {
  let latest: RainDay | undefined;
  for (const day of days) {
    if (day.date < today && day.rainMm >= minMm && (!latest || day.date > latest.date)) {
      latest = day;
    }
  }
  return latest
    ? { date: latest.date, mm: latest.rainMm, daysAgo: daysBetween(latest.date, today) }
    : null;
}

export interface RainAhead {
  mm: number;
  /** Highest chance, 0 to 100, on the days that bring the rain. Absent when none is expected. */
  probPct?: number;
  /** The first hour with noticeable rain, where the forecast has hours. */
  startsAt?: PlotTime;
  /** The date that brings the most of it. */
  wettest?: ISODate;
  /** How much of the time asked for has a forecast, in hours. */
  hoursKnown: number;
}

/**
 * Rain still to come. Rain that fell earlier today does not count, so advice given on a wet
 * afternoon does not promise the same rain twice.
 */
export function rainAhead(days: readonly WeatherDay[], now: PlotTime, hours = 48): RainAhead {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const rainOn = new Map<WeatherDay, number>();
  let hoursKnown = 0;
  let startsAt: PlotTime | undefined;
  for (let n = 0; n < hours; n++) {
    const date = addDays(now.date, Math.floor((now.hour + n) / 24));
    const hour = (now.hour + n) % 24;
    const day = byDate.get(date);
    if (!day) continue;
    hoursKnown++;
    const inHour = day.rainByHourMm?.[hour];
    rainOn.set(day, (rainOn.get(day) ?? 0) + (inHour ?? day.rainMm / 24));
    if (!startsAt && inHour !== undefined && inHour >= NOTICEABLE_MM_PER_HOUR) {
      startsAt = { date, hour };
    }
  }

  const wet = [...rainOn].filter(([, mm]) => mm >= 0.1).sort(([, a], [, b]) => b - a);
  const chances = wet.flatMap(([day]) => day.rainProb ?? []);
  const mm = [...rainOn.values()].reduce((sum, rain) => sum + rain, 0);
  return {
    mm: Math.round(mm * 10) / 10,
    hoursKnown,
    ...(chances.length ? { probPct: Math.max(...chances) } : {}),
    ...(startsAt ? { startsAt } : {}),
    ...(wet[0] ? { wettest: wet[0][0].date } : {}),
  };
}
