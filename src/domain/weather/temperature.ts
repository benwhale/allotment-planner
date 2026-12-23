/** Soil temperature for sowing decisions, and the usual temperature for dates beyond the forecast. */
import { addDays, dayOfYear, monthOf, onYear } from '../dates';
import type { ClimateStats, ISODate, WeatherDay } from '../types';

export interface SoilTemperature {
  /** Mean of the 09:00 values at 6 cm over the last five days, today included. */
  recentC: number;
  /** The coldest 09:00 value in the next five days, or null when there is no forecast. */
  coldestAheadC: number | null;
}

const DAYS = 5;

/** What a sowing gate compares with `CropMethod.minSoilTempC`. Null without recent readings. */
export function soilTemperature(
  days: readonly WeatherDay[],
  today: ISODate,
): SoilTemperature | null {
  const between = (from: ISODate, to: ISODate) =>
    days.flatMap((d) =>
      d.date >= from && d.date <= to && d.soilTemp6cmC !== undefined ? [d.soilTemp6cmC] : [],
    );
  const recent = between(addDays(today, 1 - DAYS), today);
  if (recent.length === 0) return null;
  const ahead = between(addDays(today, 1), addDays(today, DAYS));
  const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
  return {
    recentC: Math.round(mean * 10) / 10,
    coldestAheadC: ahead.length ? Math.min(...ahead) : null,
  };
}

/**
 * Usual temperatures on a date, read between the middles of the months. Null until the history of
 * the place has loaded.
 */
export function usualTemperature(
  stats: ClimateStats | null | undefined,
  date: ISODate,
): { tMinC: number; tMaxC: number } | null {
  const normals = stats?.normals;
  if (!normals) return null;
  const month = monthOf(date) - 1;
  const day = Number(date.slice(8));
  const [before, after] = day < 15 ? [month + 11, month] : [month, month + 1];
  const middle = (m: number) => dayOfYear(onYear(`${String(m + 1).padStart(2, '0')}-15`, 2001));
  const [start, end] = [middle(before % 12), middle(after % 12)];
  const span = (end - start + 365) % 365;
  const share = ((dayOfYear(onYear(date.slice(5), 2001)) - start + 365) % 365) / span;
  const at = (values: number[]) => {
    const [a, b] = [values[before % 12] ?? 0, values[after % 12] ?? 0];
    return Math.round((a + (b - a) * share) * 10) / 10;
  };
  return { tMinC: at(normals.tMinC), tMaxC: at(normals.tMaxC) };
}
