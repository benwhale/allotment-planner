/** One tidy run of days from the weather cache and the rain gauge, with gaps filled honestly. */
import { addDays, DEFAULT_TIME_ZONE, daysBetween } from '../dates';
import type { ISODate, RainReading, WeatherDay } from '../types';
import { hourOn } from './clock';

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

  const gauge = new Map<ISODate, RainReading>();
  for (const r of [...rainReadings].sort((a, b) => a.createdAt - b.createdAt)) {
    if (r.date <= today) gauge.set(r.date, r);
  }

  const days: DayWeather[] = [];
  const end = addDays(today, horizonDays);
  for (let date = start; date <= end; date = addDays(date, 1)) {
    const cached = known.get(date);
    const hoursGone = date < today ? 24 : date === today ? hour : 0;
    const day: DayWeather = cached
      ? fromCache(cached, hoursGone, timeZone)
      : { date, rainMm: 0, fallenMm: 0, et0Mm: Number.NaN, source: 'filled' };
    const reading = gauge.get(date);
    days.push(reading ? withGauge(day, reading, timeZone) : day);
  }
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

/** The gauge knows what fell until it was read. After that the weather service has the word. */
function withGauge(day: DayWeather, reading: RainReading, timeZone: string): DayWeather {
  const { date, et0Mm, fallenByHourMm: hours, forecast } = day;
  const measured: DayWeather = {
    date,
    et0Mm,
    rainMm: reading.mm,
    fallenMm: reading.mm,
    source: 'gauge',
  };
  // Without the hours there is no telling how much of a day's forecast is still to come.
  if (!hours) return measured;
  // A new reading is a new row, and an undo brings the old one back as it was made.
  const readAt = hourOn(date, reading.createdAt, timeZone) ?? 24;
  const [before, after] = [hours.slice(0, readAt), hours.slice(readAt)];
  measured.fallenMm = reading.mm + total(after);
  measured.rainMm = measured.fallenMm;
  if (forecast) {
    measured.forecast = forecast;
    measured.rainMm += counted(forecast.rainMm, forecast.probPct);
  }
  // A gauge has no clock, so its rain takes the pattern that the weather service saw.
  const seen = total(before);
  if (seen > 0 || reading.mm === 0) {
    const scale = seen > 0 ? reading.mm / seen : 0;
    measured.fallenByHourMm = [...before.map((mm) => mm * scale), ...after];
  }
  return measured;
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
 * days since the last look, following the weather service's pattern of wet and dry days. The shares
 * add up to the total, to a tenth of a millimetre.
 */
export function spreadGaugeTotal(input: {
  totalMm: number;
  /** First and last day the gauge was collecting. */
  from: ISODate;
  to: ISODate;
  /** From a timeline made without the gauge. Only rain that has fallen counts. */
  days: readonly Pick<DayWeather, 'date' | 'fallenMm'>[];
}): { date: ISODate; mm: number }[] {
  const { totalMm, from, to, days } = input;
  const fallen = new Map(days.map((d) => [d.date, d.fallenMm]));
  const count = Math.max(1, daysBetween(from, to) + 1);
  const dates = Array.from({ length: count }, (_, i) => addDays(from, i));
  const seen = total(dates.map((date) => fallen.get(date) ?? 0));
  const tenths = (mm: number) => Math.round(mm * 10);
  let soFar = 0;
  let given = 0;
  return dates.map((date) => {
    // Rain the service missed altogether goes on the last day, when the user saw it.
    soFar += seen > 0 ? (fallen.get(date) ?? 0) / seen : Number(date === dates.at(-1));
    const share = tenths(totalMm * soFar) - given;
    given += share;
    return { date, mm: share / 10 };
  });
}
