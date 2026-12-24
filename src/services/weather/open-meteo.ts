/**
 * Open-Meteo: free, no key, open to browsers, CC BY 4.0 (https://open-meteo.com/en/licence).
 * Documentation: https://open-meteo.com/en/docs and /en/docs/historical-weather-api.
 *
 * Both requests below were checked against the live service on 23 Dec 2026, for a sample place:
 *   https://api.open-meteo.com/v1/forecast?latitude=52.5&longitude=-1.9&daily=…&hourly=…
 *     &past_days=92&forecast_days=16&timezone=Europe/London&timeformat=unixtime
 *   https://archive-api.open-meteo.com/v1/archive?latitude=52.5&longitude=-1.9
 *     &start_date=1996-01-01&end_date=2025-12-31&daily=temperature_2m_min,…
 *     &models=era5_seamless&timezone=Europe/London&timeformat=unixtime
 *
 * `models=era5_seamless` (ERA5-Land with ERA5) keeps one method over all 30 years. The default
 * blend changes over time and would show up as a false trend.
 */
import { z } from 'zod';
import { addDays } from '@/domain/dates';
import type { DailyClimate } from '@/domain/frost';
import type { ISODate, WeatherDay } from '@/domain/types';
import {
  type ForecastRequest,
  WeatherError,
  type WeatherPlace,
  type WeatherProvider,
} from './provider';
import { localTimeIn } from './zone';

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';
const TIMEOUT_MS = 30_000;
const HOUR_MS = 3_600_000;

// ── Requests ─────────────────────────────────────────────────────────────────

const forecastDaily = [
  'temperature_2m_min',
  'temperature_2m_max',
  'precipitation_sum',
  'et0_fao_evapotranspiration',
  'precipitation_probability_max',
  'wind_gusts_10m_max',
  'weather_code',
  'sunshine_duration',
] as const;
const forecastHourly = [
  'temperature_2m',
  'relative_humidity_2m',
  'cloud_cover',
  'wind_speed_10m',
  'precipitation',
  'soil_temperature_6cm',
] as const;
const archiveDaily = [
  'temperature_2m_min',
  'temperature_2m_max',
  'precipitation_sum',
  'et0_fao_evapotranspiration',
] as const;

const where = (place: WeatherPlace) => ({
  latitude: String(place.lat),
  longitude: String(place.lon),
  timezone: place.timezone,
  // Text times carry one fixed distance from UTC for the whole reply; see zone.ts.
  timeformat: 'unixtime',
});

export function forecastUrl(
  place: WeatherPlace,
  { pastDays, forecastDays }: Pick<ForecastRequest, 'pastDays' | 'forecastDays'>,
): string {
  return `${FORECAST_URL}?${new URLSearchParams({
    ...where(place),
    daily: forecastDaily.join(),
    hourly: forecastHourly.join(),
    past_days: String(pastDays),
    forecast_days: String(forecastDays),
  })}`;
}

export function archiveUrl(place: WeatherPlace, from: ISODate, to: ISODate): string {
  return `${ARCHIVE_URL}?${new URLSearchParams({
    ...where(place),
    start_date: from,
    end_date: to,
    daily: archiveDaily.join(),
    models: 'era5_seamless',
  })}`;
}

// ── Replies ──────────────────────────────────────────────────────────────────

/** Any single value can be missing: the last days of a forecast often lack some variables. */
const Values = z.array(z.number().nullable());
const seriesOf = <K extends string>(names: readonly K[]) =>
  z.object({
    time: z.array(z.number()),
    ...(Object.fromEntries(names.map((n) => [n, Values.default([])])) as Record<
      K,
      z.ZodDefault<typeof Values>
    >),
  });

const ForecastReply = z.object({
  utc_offset_seconds: z.number(),
  daily: seriesOf(forecastDaily),
  hourly: seriesOf(forecastHourly),
});
const ArchiveReply = z.object({
  utc_offset_seconds: z.number(),
  daily: seriesOf(archiveDaily),
});

function read<T>(schema: z.ZodType<T>, reply: unknown): T {
  const parsed = schema.safeParse(reply);
  if (!parsed.success) {
    throw new WeatherError('failed', `Unexpected reply: ${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

/** Times of daily values are local midnights in UTC, so the reply's own offset gives the date. */
const dateOf = (seconds: number, offsetSeconds: number): ISODate =>
  new Date((seconds + offsetSeconds) * 1000).toISOString().slice(0, 10);

/** Two decimals, and never negative zero. */
const tidy = (value: number) => Math.round(value * 100) / 100 + 0;
const isNumber = (value: number | null | undefined): value is number => typeof value === 'number';

/** One hourly reading. When the clocks go back, a day has the same local hour twice. */
interface Reading {
  hour: number;
  temperature: number | null;
  humidity: number | null;
  cloud: number | null;
  wind: number | null;
  soil: number | null;
}
interface DayHours {
  readings: Reading[];
  /** Rain that fell from each local hour to the next. */
  rain: number[];
  rainHours: number;
}

function hoursByDate(
  hourly: z.infer<typeof ForecastReply>['hourly'],
  timezone: string,
): Map<ISODate, DayHours> {
  const localTime = localTimeIn(timezone);
  const byDate = new Map<ISODate, DayHours>();
  const hoursOn = (date: ISODate) => {
    let hours = byDate.get(date);
    if (!hours) {
      hours = { readings: [], rain: Array(24).fill(0), rainHours: 0 };
      byDate.set(date, hours);
    }
    return hours;
  };
  hourly.time.forEach((seconds, i) => {
    const { date, hour } = localTime(seconds * 1000);
    hoursOn(date).readings.push({
      hour,
      temperature: hourly.temperature_2m[i] ?? null,
      humidity: hourly.relative_humidity_2m[i] ?? null,
      cloud: hourly.cloud_cover[i] ?? null,
      wind: hourly.wind_speed_10m[i] ?? null,
      soil: hourly.soil_temperature_6cm[i] ?? null,
    });
    // Rain is the sum of the hour before its time stamp.
    const rain = hourly.precipitation[i];
    if (isNumber(rain)) {
      const fell = localTime(seconds * 1000 - HOUR_MS);
      const bucket = hoursOn(fell.date);
      bucket.rain[fell.hour] = tidy((bucket.rain[fell.hour] ?? 0) + rain);
      bucket.rainHours++;
    }
  });
  return byDate;
}

/** 18:00 the evening before to 09:00 on the date itself. */
function nightEnding(
  byDate: Map<ISODate, DayHours>,
  date: ISODate,
): WeatherDay['night'] | undefined {
  const [evening, morning] = [byDate.get(addDays(date, -1)), byDate.get(date)];
  const readings = [
    ...(evening?.readings.filter((r) => r.hour >= 18) ?? []),
    ...(morning?.readings.filter((r) => r.hour <= 9) ?? []),
  ];
  const over = (field: 'temperature' | 'cloud' | 'wind') =>
    readings.map((r) => r[field]).filter(isNumber);
  const temperatures = over('temperature');
  // With hours missing, the coldest one may be among them.
  if (temperatures.length < 14) return undefined;
  const mean = (values: number[]) =>
    values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : undefined;
  const [cloudPct, windKmh] = [mean(over('cloud')), mean(over('wind'))];
  return {
    minC: Math.min(...temperatures),
    ...(cloudPct === undefined ? {} : { cloudPct }),
    ...(windKmh === undefined ? {} : { windKmh }),
  };
}

export function parseForecast(
  reply: unknown,
  place: WeatherPlace,
  { today, fetchedAt }: Pick<ForecastRequest, 'today' | 'fetchedAt'>,
): WeatherDay[] {
  const { daily, hourly, utc_offset_seconds } = read(ForecastReply, reply);
  const byDate = hoursByDate(hourly, place.timezone);
  return daily.time.flatMap((seconds, i): WeatherDay[] => {
    const date = dateOf(seconds, utc_offset_seconds);
    const tMinC = daily.temperature_2m_min[i];
    const tMaxC = daily.temperature_2m_max[i];
    const rainMm = daily.precipitation_sum[i];
    const et0Mm = daily.et0_fao_evapotranspiration[i];
    // The water model needs all four, so a day without them is a day we do not have.
    if (!isNumber(tMinC) || !isNumber(tMaxC) || !isNumber(rainMm) || !isNumber(et0Mm)) return [];

    const day: WeatherDay = {
      key: `${place.key}:${date}`,
      date,
      kind: date < today ? 'observed' : 'forecast',
      rainMm,
      et0Mm,
      tMinC,
      tMaxC,
      fetchedAt,
    };
    const optional = {
      rainProb: daily.precipitation_probability_max[i],
      gustKmh: daily.wind_gusts_10m_max[i],
      weatherCode: daily.weather_code[i],
    };
    for (const [field, value] of Object.entries(optional)) {
      if (isNumber(value)) Object.assign(day, { [field]: value });
    }
    const sunshine = daily.sunshine_duration[i];
    if (isNumber(sunshine)) day.sunHours = Math.round(sunshine / 360) / 10;

    const hours = byDate.get(date);
    if (hours) {
      // 23 hours is a whole day when the clocks go forward.
      if (hours.rainHours >= 23) {
        // The source's own total runs from 23:00 to 23:00, so the hours of the day itself are added.
        day.rainMm = tidy(hours.rain.reduce((sum, mm) => sum + mm, 0));
        if (date <= addDays(today, 2)) day.rainByHourMm = hours.rain;
      }
      const soil = hours.readings.find((r) => r.hour === 9)?.soil;
      if (isNumber(soil)) day.soilTemp6cmC = tidy(soil);
      const humidity = hours.readings.map((r) => r.humidity).filter(isNumber);
      if (humidity.length >= 23) day.humidHours90 = humidity.filter((h) => h >= 90).length;
    }
    const night = nightEnding(byDate, date);
    if (night) day.night = night;
    return [day];
  });
}

export function parseArchive(reply: unknown): DailyClimate[] {
  const { daily, utc_offset_seconds } = read(ArchiveReply, reply);
  return daily.time.flatMap((seconds, i): DailyClimate[] => {
    const tMinC = daily.temperature_2m_min[i];
    if (!isNumber(tMinC)) return [];
    const day: DailyClimate = { date: dateOf(seconds, utc_offset_seconds), tMinC };
    const [tMaxC, rainMm, et0Mm] = [
      daily.temperature_2m_max[i],
      daily.precipitation_sum[i],
      daily.et0_fao_evapotranspiration[i],
    ];
    if (isNumber(tMaxC)) day.tMaxC = tMaxC;
    if (isNumber(rainMm)) day.rainMm = rainMm;
    if (isNumber(et0Mm)) day.et0Mm = et0Mm;
    return [day];
  });
}

// ── Network ──────────────────────────────────────────────────────────────────

async function getJson(url: string, signal: AbortSignal): Promise<unknown> {
  const timeout = new AbortController();
  const giveUp = () => timeout.abort();
  const timer = setTimeout(giveUp, TIMEOUT_MS);
  signal.addEventListener('abort', giveUp);
  try {
    // No referrer: the source does not need to know which site is asking.
    const response = await fetch(url, { signal: timeout.signal, referrerPolicy: 'no-referrer' });
    if (response.ok) return await response.json();
    const reason = await response
      .json()
      .then((body: { reason?: unknown }) => String(body.reason ?? ''))
      .catch(() => '');
    const seconds = Number(response.headers.get('Retry-After'));
    throw new WeatherError(
      response.status === 429 ? 'busy' : 'failed',
      `HTTP ${response.status} ${reason}`.trim(),
      seconds > 0 ? seconds * 1000 : undefined,
    );
  } catch (error) {
    if (error instanceof WeatherError || signal.aborted) throw error;
    // Browsers give the same error for every kind of lost connection.
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    throw new WeatherError(online ? 'failed' : 'offline', String(error));
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', giveUp);
  }
}

export const openMeteo: WeatherProvider = {
  attribution: { text: 'Weather data by Open-Meteo.com', href: 'https://open-meteo.com/' },
  forecast: async (place, request, signal) =>
    parseForecast(await getJson(forecastUrl(place, request), signal), place, request),
  history: async (place, from, to, signal) =>
    parseArchive(await getJson(archiveUrl(place, from, to), signal)),
};
