/** One tidy run of days from the weather cache and the rain gauge, with gaps filled honestly. */
import { addDays, daysBetween } from '../dates';
import type { ISODate, RainReading, WeatherDay } from '../types';

export interface DayWeather {
  date: ISODate;
  /** Rain to count on. Unlikely rain in a forecast counts for less than its headline amount. */
  rainMm: number;
  et0Mm: number;
  /** `filled` = no data for the day: average drying and no rain. */
  source: 'gauge' | 'observed' | 'forecast' | 'filled';
  /** What the forecast says before it is weighed. Only on forecast days. */
  forecast?: { rainMm: number; probPct: number };
}

export interface Timeline {
  days: DayWeather[];
  today: ISODate;
  /** Position of today in `days`. */
  todayIndex: number;
  /** The run starts after a gap too long to bridge, so earlier history was dropped. */
  afterGap: boolean;
}

/** Longer gaps than this restart the estimate. */
const MAX_GAP_DAYS = 7;
/** With nothing newer than this there is no estimate at all. */
const MAX_STALE_DAYS = 14;
const MAX_HISTORY_DAYS = 400;
export const HORIZON_DAYS = 14;
/** Rain this likely counts in full. A forecast with no probability is taken to be this likely. */
export const LIKELY_PCT = 70;

/** Null when there is no recent weather, for example before a location is set. */
export function buildTimeline(input: {
  weather: WeatherDay[];
  rainReadings?: RainReading[];
  today: ISODate;
  horizonDays?: number;
}): Timeline | null {
  const { weather, rainReadings = [], today, horizonDays = HORIZON_DAYS } = input;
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

  const gauge = new Map<ISODate, number>();
  for (const r of [...rainReadings].sort((a, b) => a.updatedAt - b.updatedAt)) {
    gauge.set(r.date, r.mm);
  }

  const days: DayWeather[] = [];
  const end = addDays(today, horizonDays);
  for (let date = start; date <= end; date = addDays(date, 1)) {
    const measured = gauge.get(date);
    const day = known.get(date);
    const base = day ? fromCache(day) : { rainMm: 0, et0Mm: 0, source: 'filled' as const };
    days.push({
      date,
      ...base,
      ...(measured === undefined || date > today
        ? {}
        : { rainMm: measured, source: 'gauge' as const }),
    });
    if (!day) (days.at(-1) as DayWeather).et0Mm = Number.NaN;
  }
  fillDrying(days);
  return { days, today, todayIndex: daysBetween(start, today), afterGap };
}

/** What was measured beats a forecast; otherwise the newest wins. */
function isBetter(a: WeatherDay, b: WeatherDay): boolean {
  if (a.kind !== b.kind) return a.kind === 'observed';
  return a.fetchedAt > b.fetchedAt;
}

function fromCache(day: WeatherDay): Omit<DayWeather, 'date'> {
  if (day.kind === 'observed') {
    return { rainMm: day.rainMm, et0Mm: day.et0Mm, source: 'observed' };
  }
  const probPct = day.rainProb ?? LIKELY_PCT;
  return {
    rainMm: day.rainMm * Math.min(1, probPct / LIKELY_PCT),
    et0Mm: day.et0Mm,
    source: 'forecast',
    forecast: { rainMm: day.rainMm, probPct },
  };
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

/**
 * A rain gauge emptied every few days holds one total for all of them. This shares it out over the
 * days since the last look, following the weather service's pattern of wet and dry days.
 */
export function spreadGaugeTotal(input: {
  totalMm: number;
  /** First and last day the gauge was collecting. */
  from: ISODate;
  to: ISODate;
  weather: WeatherDay[];
}): { date: ISODate; mm: number }[] {
  const { totalMm, from, to, weather } = input;
  const count = Math.max(1, daysBetween(from, to) + 1);
  const dates = Array.from({ length: count }, (_, i) => addDays(from, i));
  const model = dates.map((date) => {
    const found = weather.filter((w) => w.date === date);
    return (
      found.reduce<WeatherDay | null>((best, w) => (!best || isBetter(w, best) ? w : best), null)
        ?.rainMm ?? 0
    );
  });
  const sum = model.reduce((a, b) => a + b, 0);
  // Rain the model missed altogether: put it on the last day, when the user saw it.
  const shares =
    sum > 0 ? model.map((mm) => mm / sum) : dates.map((_, i) => (i === count - 1 ? 1 : 0));
  return dates.map((date, i) => ({ date, mm: round1(totalMm * (shares[i] ?? 0)) }));
}

const round1 = (n: number) => Math.round(n * 10) / 10;
