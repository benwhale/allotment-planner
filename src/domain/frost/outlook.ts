/** Frost in the days ahead: warnings for the coming nights, and whether spring's last frost has been. */
import { addDays, daysBetween, monthOf, yearOf } from '../dates';
import type { ClimateStats, ISODate, Reason, WeatherDay } from '../types';
import { AIR_FROST_C, GRASS_FROST_C } from './climate';
import { chanceOfFrostAfter, frostDates } from './dates';
import { isWorthSaying, type LearnedCold, learnedWords, nudgeOf, type PlotFrost } from './learn';

export type FrostLevel = 'air-frost' | 'ground-frost' | 'ground-frost-possible';

export interface FrostNight {
  /** The morning the night ends on. Tonight is tomorrow's date. */
  date: ISODate;
  level: FrostLevel;
  /** Lowest air temperature expected on the plot, not in the area around it. */
  tMinC: number;
  /** What the plot's own thermometer has taught, where that makes a difference to this night. */
  learned?: LearnedCold;
  /** Clear and nearly still, so the ground gets much colder than the air. */
  clearAndStill: boolean;
  reasons: Reason[];
}

/** Moving air keeps the ground close to the air temperature. */
const WINDY_KMH = 15;
const STILL_KMH = 8;
const CLEAR_PCT = 30;
/** A clear, still night can frost the ground with the air as warm as this (research 03 §4.4). */
const RADIATION_FROST_C = 4;
/** Before this hour, the night that ends today is still going on. */
const MORNING_HOUR = 9;
/** Minimum temperatures more than a week ahead are too uncertain to act on. */
const NIGHTS_AHEAD = 7;
/** No forecast reaches further than this many nights. */
const WHOLE_FORECAST = 16;

export interface OutlookOptions {
  frost?: PlotFrost;
  /** The hour now. From midnight to 09:00, the night in progress is included. */
  hour?: number;
  nights?: number;
}

/**
 * The lowest temperature of the air on the plot in the night that ends on this day, which is colder
 * in a frost pocket than the forecast for the area says, or by as much as its own thermometer has shown. When the hours of the night are not known,
 * the lowest of the day stands in for it.
 */
export function nightLow(day: WeatherDay, frost?: PlotFrost): number {
  // Adding zero turns negative zero into zero, which would otherwise be shown as "-0 °C".
  return Math.round(((day.night?.minC ?? day.tMinC) + nudgeOf(frost)) * 10) / 10 + 0;
}

/** The first and the last night that warnings look at, by the mornings that they end on. */
export function nightsAhead(
  today: ISODate,
  { hour = 12, nights = NIGHTS_AHEAD }: Pick<OutlookOptions, 'hour' | 'nights'> = {},
): { from: ISODate; to: ISODate } {
  const from = hour < MORNING_HOUR ? today : addDays(today, 1);
  return { from, to: addDays(from, nights - 1) };
}

/** The nights ahead with a risk of frost, soonest first. */
export function frostOutlook(
  days: readonly WeatherDay[],
  today: ISODate,
  { frost, ...options }: OutlookOptions = {},
): FrostNight[] {
  const { from, to } = nightsAhead(today, options);
  return days
    .filter((d) => d.date >= from && d.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((day) => nightRisk(day, frost) ?? []);
}

function nightRisk(day: WeatherDay, frost: PlotFrost | undefined): FrostNight | null {
  const tMinC = nightLow(day, frost);
  const { cloudPct, windKmh } = day.night ?? {};
  const clearAndStill =
    cloudPct !== undefined && windKmh !== undefined && cloudPct < CLEAR_PCT && windKmh < STILL_KMH;
  const windy = windKmh !== undefined && windKmh >= WINDY_KMH;

  let level: FrostLevel;
  if (tMinC <= AIR_FROST_C) level = 'air-frost';
  else if (tMinC <= GRASS_FROST_C) level = windy ? 'ground-frost-possible' : 'ground-frost';
  else if (tMinC <= RADIATION_FROST_C && clearAndStill) level = 'ground-frost-possible';
  else return null;

  const reasons: Reason[] = [{ kind: 'frost-risk', date: day.date, tMinC }];
  const learned = frost?.learned && isWorthSaying(frost.learned) ? frost.learned : undefined;
  if (learned) reasons.push({ kind: 'text', text: learnedWords(learned) });
  return {
    date: day.date,
    level,
    tMinC,
    ...(learned && { learned }),
    clearAndStill,
    reasons,
  };
}

export interface LastFrostEstimate {
  /**
   * 'expected': frost, in the air or on the ground, is in the forecast for the coming week. The
   * others are about air frost. 'likely' and 'possible': more, or less, than half of past years had
   * another one. 'probably-over': past the safe date with none in the forecast, and either the whole
   * coming week is known and clear, or no year on record had one this late. 'over': both of those, or
   * past the safe date in July with none in the forecast. From August it is always 'over'.
   */
  state: 'expected' | 'likely' | 'possible' | 'probably-over' | 'over';
  /**
   * Share of past years with an air frost later than the nights that the forecast covers. Null
   * without history, and when the user gave their own date, because the record does not decide then.
   */
  chancePct: number | null;
  /** Last night of an unbroken run in the coming week without frost. */
  clearUntil: ISODate | null;
  next?: FrostNight;
}

/** Narrows the last frost estimate as spring goes on (03 §5.2). */
export function rollingLastFrost(
  stats: ClimateStats | null | undefined,
  days: readonly WeatherDay[],
  today: ISODate,
  { frost, hour = 12 }: Pick<OutlookOptions, 'frost' | 'hour'> = {},
): LastFrostEstimate {
  // From August on, a frost in the forecast is one of autumn's.
  if (monthOf(today) >= 8) return { state: 'over', chancePct: 0, clearUntil: null };

  const frosts = frostOutlook(days, today, { frost, hour, nights: WHOLE_FORECAST }).filter(
    (night) => night.level !== 'ground-frost-possible',
  );
  const next = frosts.find((night) => night.date <= addDays(today, NIGHTS_AHEAD));
  const known = new Set(days.map((d) => d.date));
  let clearUntil: ISODate | null = null;
  for (let n = 1; n <= NIGHTS_AHEAD; n++) {
    const date = addDays(today, n);
    if (!known.has(date) || (next && next.date <= date)) break;
    clearUntil = date;
  }

  const chancePct = frost?.override?.lastFrost
    ? null
    : chanceOfFrostAfter(stats, frost?.microclimate ?? 'average', clearUntil ?? today);
  const base = { chancePct, clearUntil };
  if (next) return { ...base, state: 'expected', next };

  const { lastMedian, lastSafe } = frostDates(stats, frost, yearOf(today));
  // A frost further ahead is too uncertain to warn about, but enough not to say that it is over.
  if (today >= lastSafe && frosts.length === 0) {
    if (monthOf(today) === 7) return { ...base, state: 'over' };
    const isWeekClear = clearUntil !== null && daysBetween(today, clearUntil) >= NIGHTS_AHEAD;
    if (isWeekClear) return { ...base, state: chancePct === 0 ? 'over' : 'probably-over' };
    if (chancePct === 0) return { ...base, state: 'probably-over' };
  }
  const isLikely = chancePct === null ? today < lastMedian : chancePct >= 50;
  return { ...base, state: isLikely ? 'likely' : 'possible' };
}
