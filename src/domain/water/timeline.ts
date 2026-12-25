/** One tidy run of days from the weather cache and the rain gauge, with gaps filled honestly. */

import { hourOn } from '../clock';
import { addDays, DEFAULT_TIME_ZONE, daysBetween } from '../dates';
import type { ISODate, RainReading, WeatherDay } from '../types';
import { withGauge } from './gauge';

export interface DayWeather {
  date: ISODate;
  /** Rain to count on by the end of the day: what has fallen, and what is likely to follow. */
  rainMm: number;
  /** The part of it that is on the ground already. Nothing yet for days to come. */
  fallenMm: number;
  /** `fallenMm` hour by hour, where that is known: value h fell between h:00 and h+1:00. */
  fallenByHourMm?: number[];
  et0Mm: number;
  /** `filled` = no data for the day: average drying and no rain. */
  source: 'gauge' | 'observed' | 'forecast' | 'filled';
  /** Rain still to come, whether or not it is likely enough to count on. */
  forecast?: { rainMm: number; probPct: number };
}

export interface Timeline {
  days: DayWeather[];
  today: ISODate;
  /** Position of today in `days`. */
  todayIndex: number;
  /** The run starts after a gap too long to bridge, so earlier history was dropped. */
  afterGap: boolean;
  /** The plot's, for telling what time of day something was logged. */
  timeZone: string;
}

/** Longer gaps than this restart the estimate. */
const MAX_GAP_DAYS = 7;
/** With nothing newer than this there is no estimate at all. */
const MAX_STALE_DAYS = 14;
const MAX_HISTORY_DAYS = 400;
export const HORIZON_DAYS = 14;
/** Rain this likely is counted on. A forecast with no probability is taken to be this likely. */
export const LIKELY_PCT = 70;

/** For what the records can tell without any weather. */
export const noWeather = (today: ISODate, timeZone = DEFAULT_TIME_ZONE): Timeline => ({
  days: [],
  today,
  todayIndex: -1,
  afterGap: false,
  timeZone,
});

/** Null when there is no recent weather, for example before a location is set. */
export function buildTimeline(input: {
  weather: WeatherDay[];
  rainReadings?: RainReading[];
  today: ISODate;
  /** The hour at the plot, 0 to 23, to tell rain that has fallen today from rain to come. */
  hour?: number | undefined;
  timeZone?: string | undefined;
  horizonDays?: number;
}): Timeline | null {
  const { weather, rainReadings = [], today, hour = 0, horizonDays = HORIZON_DAYS } = input;
  const timeZone = input.timeZone ?? DEFAULT_TIME_ZONE;
  const known = new Map<ISODate, WeatherDay>();
  for (const day of weather) {
    const other = known.get(day.date);
    if (!other || isBetter(day, other)) known.set(day.date, day);
  }
  const past = [...known.keys()].filter((d) => d <= today).sort();
  const latest = past.at(-1);
  if (!latest || daysBetween(latest, today) > MAX_STALE_DAYS) return null;

  let start = latest;
  let afterGap = false;
  for (const date of past.reverse()) {
    if (daysBetween(date, start) > MAX_GAP_DAYS + 1) {
      afterGap = true;
      break;
    }
    if (daysBetween(date, today) > MAX_HISTORY_DAYS) break;
    start = date;
  }

  const reported: DayWeather[] = [];
  const end = addDays(today, horizonDays);
  for (let date = start; date <= end; date = addDays(date, 1)) {
    const cached = known.get(date);
    const hoursGone = date < today ? 24 : date === today ? hour : 0;
    reported.push(
      cached
        ? fromCache(cached, hoursGone, timeZone)
        : { date, rainMm: 0, fallenMm: 0, et0Mm: Number.NaN, source: 'filled' },
    );
  }
  const read = rainReadings.filter((r) => r.date <= today);
  const days = read.length > 0 ? withGauge(reported, read, timeZone) : reported;
  fillDrying(days);
  return { days, today, todayIndex: daysBetween(start, today), afterGap, timeZone };
}

/** What was measured beats a forecast; otherwise the newest wins. */
function isBetter(a: WeatherDay, b: WeatherDay): boolean {
  if (a.kind !== b.kind) return a.kind === 'observed';
  return a.fetchedAt > b.fetchedAt;
}

const total = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** Rain that is likely counts, and rain that is only possible does not. */
const counted = (rainMm: number, probPct: number) => (probPct >= LIKELY_PCT ? rainMm : 0);

function fromCache(cached: WeatherDay, hoursGone: number, timeZone: string): DayWeather {
  const { date, et0Mm, rainMm, rainByHourMm: hours } = cached;
  if (cached.kind === 'observed') {
    const day: DayWeather = { date, et0Mm, rainMm, fallenMm: rainMm, source: 'observed' };
    return hours ? { ...day, fallenByHourMm: hours } : day;
  }

  const probPct = cached.rainProb ?? LIKELY_PCT;
  const isOver = hoursGone === 24;
  if (!hours) {
    const day: DayWeather = {
      date,
      et0Mm,
      rainMm: counted(rainMm, probPct),
      fallenMm: 0,
      source: 'forecast',
    };
    // A day that is over but was never looked up again: its forecast is all there is to go on.
    return isOver ? { ...day, fallenMm: day.rainMm } : { ...day, forecast: { rainMm, probPct } };
  }
  // The hours before the last update are known. The hours since then are still only a forecast.
  const hoursKnown = hourOn(date, cached.fetchedAt, timeZone) ?? 0;
  const fallenByHourMm = hours.map((mm, h) => {
    if (h >= hoursGone) return 0;
    return h < hoursKnown ? mm : counted(mm, probPct);
  });
  const fallenMm = total(fallenByHourMm);
  const forecast = { rainMm: total(hours.slice(hoursGone)), probPct };
  const day: DayWeather = {
    date,
    et0Mm,
    rainMm: fallenMm + counted(forecast.rainMm, probPct),
    fallenMm,
    fallenByHourMm,
    source: hoursKnown > 0 ? 'observed' : 'forecast',
  };
  return isOver ? day : { ...day, forecast };
}

/** Days with no data dry at the average rate of the nearest known days. */
function fillDrying(days: DayWeather[]): void {
  const known = days.map((d, i) => ({ i, et0: d.et0Mm })).filter((d) => !Number.isNaN(d.et0));
  for (const [i, day] of days.entries()) {
    if (!Number.isNaN(day.et0Mm)) continue;
    const nearest = [...known].sort((a, b) => Math.abs(a.i - i) - Math.abs(b.i - i)).slice(0, 7);
    day.et0Mm = nearest.reduce((sum, d) => sum + d.et0, 0) / Math.max(1, nearest.length);
  }
}
