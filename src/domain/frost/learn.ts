/** How much colder or warmer the plot gets than the forecast, from the owner's own thermometer. */
import { addDays, daysBetween } from '../dates';
import type { ColdReading, FrostSettings, ISODate, WeatherDay } from '../types';
import { type Microclimate, microclimates } from './dates';

/** From this many cold readings on, the plot's own figure takes the place of the one for its kind. */
export const READINGS_NEEDED = 4;
/** Older ones may be from before a hedge was cut, or another thermometer. */
const LATEST_READINGS = 20;
/**
 * A hollow fills with cold air on the nights that frost comes on, and hardly on a mild one. So only
 * nights that were forecast to be about this cold, or colder, say what a frosty one will be like.
 */
const COLD_NIGHT_C = 8;
/**
 * A thermometer against a shed wall reads too warm, and believing it would cost plants. So the app
 * goes less far that way than the other.
 */
const COLDEST_C = -6;
const WARMEST_C = 2;
const MORNING_MS = 9 * 3_600_000;

export interface LearnedCold {
  /** What to add to the forecast for the area. Below zero on a plot that gets colder. */
  tempC: number;
  /** How many readings say so, and the furthest apart that they are. */
  readings: number;
  coldestC: number;
  warmestC: number;
  /** The readings say more than the app goes along with, so `tempC` is as far as it goes. */
  isLimited?: true;
}

/** What a night's low depends on: the settings of the plot, and what its thermometer has taught. */
export type PlotFrost = FrostSettings & { learned?: LearnedCold };

export interface ComparedReading {
  reading: ColdReading;
  /** The lowest that the weather service had for the same nights. Null when it is not known. */
  areaMinC: number | null;
  /** Below zero when the plot was colder. */
  differenceC: number | null;
  /** Whether the app learns from it. */
  use: 'counts' | 'too-mild' | 'unknown';
}

const tenths = (c: number) => Math.round(c * 10) / 10 + 0;

/**
 * The lowest of the area from the day a thermometer was set back to the day it was read, both by
 * day. Null unless the weather of every night between is known from after it was over.
 */
export function areaLow(
  days: readonly WeatherDay[],
  { since, date }: Pick<ColdReading, 'since' | 'date'>,
): number | null {
  const known = new Map(days.map((day) => [day.date, day]));
  const nights = Array.from({ length: Math.max(0, daysBetween(since, date)) }, (_, n) =>
    known.get(addDays(since, n + 1)),
  );
  const lows = nights.flatMap((day) => (day && isOver(day) ? [day.night?.minC ?? day.tMinC] : []));
  return lows.length > 0 && lows.length === nights.length ? Math.min(...lows) : null;
}

/** What was fetched before the morning was still a forecast. The archive says 0, and knows. */
const isOver = ({ kind, date, fetchedAt }: WeatherDay) =>
  kind === 'observed' || fetchedAt >= Date.parse(date) + MORNING_MS;

/** Each reading beside what the weather service had for the same nights, the latest first. */
export function compareReadings(
  readings: readonly ColdReading[],
  days: readonly WeatherDay[],
): ComparedReading[] {
  return [...readings]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((reading) => {
      const areaMinC = reading.areaMinC ?? areaLow(days, reading);
      if (areaMinC === null) return { reading, areaMinC, differenceC: null, use: 'unknown' };
      const use = areaMinC <= COLD_NIGHT_C ? 'counts' : 'too-mild';
      return { reading, areaMinC, differenceC: tenths(reading.minC - areaMinC), use };
    });
}

/** Null until there are enough readings. The middle one decides, so that one slip does no harm. */
export function learnCold(compared: readonly ComparedReading[]): LearnedCold | null {
  const differences = compared
    .flatMap(({ use, differenceC }) =>
      use === 'counts' && differenceC !== null ? differenceC : [],
    )
    .slice(0, LATEST_READINGS)
    .sort((a, b) => a - b);
  const [coldestC, warmestC] = [differences[0], differences.at(-1)];
  if (differences.length < READINGS_NEEDED || coldestC === undefined || warmestC === undefined)
    return null;
  const half = differences.length / 2;
  const middle = differences.slice(Math.ceil(half) - 1, Math.floor(half) + 1);
  const median = middle.reduce((sum, c) => sum + c, 0) / middle.length;
  const tempC = tenths(Math.min(WARMEST_C, Math.max(COLDEST_C, median)));
  const isLimited = median > WARMEST_C || median < COLDEST_C;
  return {
    ...{ tempC, readings: differences.length, coldestC, warmestC },
    ...(isLimited && { isLimited }),
  };
}

/** What a night on the plot differs from the forecast: learned, or else usual for its kind. */
export const nudgeOf = (frost: PlotFrost | undefined): number =>
  frost?.learned?.tempC ?? microclimates[frost?.microclimate ?? 'average'].tempC;

/** The kind of plot that is usually about as much colder or warmer as this one turned out to be. */
export function kindLike({ tempC }: Pick<LearnedCold, 'tempC'>): Microclimate {
  const kinds = Object.keys(microclimates) as Microclimate[];
  const off = (kind: Microclimate) => Math.abs(microclimates[kind].tempC - tempC);
  return kinds.reduce((best, kind) => (off(kind) < off(best) ? kind : best), 'average');
}

/** Whether anything is worth saying about it: half a degree is less than thermometers differ. */
export const isWorthSaying = ({ tempC }: Pick<LearnedCold, 'tempC'>): boolean =>
  Math.round(Math.abs(tempC)) >= 1;

/** 'Your plot gets about 2 °C colder than the forecast' */
export function learnedWords(learned: Pick<LearnedCold, 'tempC'>): string {
  if (!isWorthSaying(learned)) return 'Your plot gets about as cold as the forecast';
  const { tempC } = learned;
  return `Your plot gets about ${Math.round(Math.abs(tempC))}\u00a0°C ${tempC < 0 ? 'colder' : 'warmer'} than the forecast`;
}

/** The first day that can have been the one before a reading: the last one, or the day before. */
export function lastSetBack(readings: readonly ColdReading[], date: ISODate): ISODate {
  const before = readings.filter((r) => r.date < date).map((r) => r.date);
  return before.sort().at(-1) ?? addDays(date, -1);
}
