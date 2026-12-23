/** What the app needs from a weather source. Open-Meteo is the only one for now. */
import type { DailyClimate } from '@/domain/frost';
import type { ISODate, WeatherDay } from '@/domain/types';

/** Where to ask about. Always rounded, so the exact plot never leaves the device. */
export interface WeatherPlace {
  /** `${lat},${lon}` to two decimals, about a kilometre. Prefix of every cached day's key. */
  key: string;
  lat: number;
  lon: number;
  timezone: string;
}

export interface ForecastRequest {
  /** Today on the plot. Days before it are 'observed'. */
  today: ISODate;
  /** Epoch ms, stamped on every day. */
  fetchedAt: number;
  /** 0 to 92. */
  pastDays: number;
  /** 1 to 16, today included. */
  forecastDays: number;
}

export interface WeatherProvider {
  attribution: { text: string; href: string };
  forecast(
    place: WeatherPlace,
    request: ForecastRequest,
    signal: AbortSignal,
  ): Promise<WeatherDay[]>;
  /** Daily history for whole years or for a gap in the cache. */
  history(
    place: WeatherPlace,
    from: ISODate,
    to: ISODate,
    signal: AbortSignal,
  ): Promise<DailyClimate[]>;
}

export type WeatherErrorKind =
  | 'offline' // no connection
  | 'busy' // the source asked us to wait
  | 'failed'; // anything else

export class WeatherError extends Error {
  readonly kind: WeatherErrorKind;
  /** How long the source asked us to wait. */
  readonly retryAfterMs: number | undefined;
  constructor(kind: WeatherErrorKind, message: string, retryAfterMs?: number) {
    super(message);
    this.name = 'WeatherError';
    this.kind = kind;
    this.retryAfterMs = retryAfterMs;
  }
}

/** Rounds to two decimals and drops negative zero, so that one place always has one key. */
export function placeOf(location: { lat: number; lon: number; timezone: string }): WeatherPlace {
  const round = (degrees: number) => Math.round(degrees * 100) / 100 + 0;
  const [lat, lon] = [round(location.lat), round(location.lon)];
  return { key: `${lat.toFixed(2)},${lon.toFixed(2)}`, lat, lon, timezone: location.timezone };
}
