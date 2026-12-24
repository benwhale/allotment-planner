/** One word for a day's weather, from the WMO code that forecasts use. */
import type { WeatherDay } from '../types';

export type Conditions =
  | 'sunny'
  | 'bright'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'showers'
  | 'sleet'
  | 'snow'
  | 'thunder';

export const conditionLabels: Record<Conditions, string> = {
  sunny: 'Sunny',
  bright: 'Sunny spells',
  cloudy: 'Cloudy',
  fog: 'Fog',
  drizzle: 'Drizzle',
  rain: 'Rain',
  showers: 'Showers',
  sleet: 'Sleet',
  snow: 'Snow',
  thunder: 'Thunder',
};

const SUNNY_HOURS = 6;
const BRIGHT_HOURS = 2.5;

function fromCode(code: number): Conditions {
  if (code >= 95) return 'thunder';
  if (code === 85 || code === 86 || (code >= 71 && code <= 77)) return 'snow';
  if (code >= 80) return 'showers';
  if (code === 56 || code === 57 || code === 66 || code === 67) return 'sleet';
  if (code >= 61) return 'rain';
  if (code >= 51) return 'drizzle';
  if (code === 45 || code === 48) return 'fog';
  if (code === 3) return 'cloudy';
  return code === 2 ? 'bright' : 'sunny';
}

/**
 * The daily code is the most severe one of the day, so an hour of cloud or a trace of drizzle can
 * hide a sunny day. Sunshine decides between the dry words, and a trace of rain is ignored.
 */
export function conditionsOf(day: WeatherDay): Conditions {
  const coded = day.weatherCode === undefined ? undefined : fromCode(day.weatherCode);
  const wet = coded && !['sunny', 'bright', 'cloudy', 'fog'].includes(coded);
  if (coded === 'thunder' || (wet && day.rainMm >= 0.5)) return coded;
  if (coded === undefined && day.rainMm >= 1) return 'rain';
  if (day.sunHours === undefined) return wet || !coded ? 'cloudy' : coded;
  if (day.sunHours >= SUNNY_HOURS) return 'sunny';
  if (day.sunHours >= BRIGHT_HOURS) return 'bright';
  return coded === 'fog' ? 'fog' : 'cloudy';
}
