/** Frost in the days ahead: warnings for the coming nights, and whether spring's last frost has been. */
import { addDays, daysBetween, monthOf } from '../dates';
import type { ClimateStats, FrostSettings, ISODate, Reason, WeatherDay } from '../types';
import { AIR_FROST_C, GRASS_FROST_C } from './climate';
import { chanceOfFrostAfter, frostDates, microclimates } from './dates';

export type FrostLevel = 'air-frost' | 'ground-frost' | 'ground-frost-possible';

export interface FrostNight {
  /** The morning the night ends on. Tonight is tomorrow's date. */
  date: ISODate;
  level: FrostLevel;
  /** Lowest air temperature expected on the plot, after the microclimate nudge. */
  tMinC: number;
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

export interface OutlookOptions {
  frost?: FrostSettings;
  /** The hour now. From midnight to 09:00, the night in progress is included. */
  hour?: number;
  nights?: number;
}

/** The nights ahead with a risk of frost, soonest first. */
export function frostOutlook(
  days: readonly WeatherDay[],
  today: ISODate,
  { frost, hour = 12, nights = NIGHTS_AHEAD }: OutlookOptions = {},
): FrostNight[] {
  const from = hour < MORNING_HOUR ? today : addDays(today, 1);
  const to = addDays(from, nights - 1);
  return days
    .filter((d) => d.date >= from && d.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((day) => nightRisk(day, frost) ?? []);
}

function nightRisk(day: WeatherDay, frost: FrostSettings | undefined): FrostNight | null {
  const nudge = microclimates[frost?.microclimate ?? 'average'].tempC;
  const tMinC = Math.round(((day.night?.minC ?? day.tMinC) + nudge) * 10) / 10;
  const { cloudPct, windKmh } = day.night ?? {};
  const clearAndStill =
    cloudPct !== undefined && windKmh !== undefined && cloudPct < CLEAR_PCT && windKmh < STILL_KMH;
  const windy = windKmh !== undefined && windKmh >= WINDY_KMH;

  let level: FrostLevel;
  if (tMinC <= AIR_FROST_C) level = 'air-frost';
  else if (tMinC <= GRASS_FROST_C) level = windy ? 'ground-frost-possible' : 'ground-frost';
  else if (tMinC <= RADIATION_FROST_C && clearAndStill) level = 'ground-frost-possible';
  else return null;

  return {
    date: day.date,
    level,
    tMinC,
    clearAndStill,
    reasons: [{ kind: 'frost-risk', date: day.date, tMinC }],
  };
}

export interface LastFrostEstimate {
  /**
   * 'expected': frost is in the forecast. 'likely' and 'possible': more, or less, than half of past
   * years had another one. 'probably-over': past the safe date with a clear week ahead. 'over': no
   * year on record had one this late, or it is summer.
   */
  state: 'expected' | 'likely' | 'possible' | 'probably-over' | 'over';
  /** Share of past years with an air frost later than the nights already covered by the forecast. */
  chancePct: number | null;
  /** Last night of an unbroken run in the forecast with no risk of frost. */
  clearUntil: ISODate | null;
  next?: FrostNight;
}

/** Narrows the last frost estimate as spring goes on (03 §5.2). For use from January to July. */
export function rollingLastFrost(
  stats: ClimateStats | null | undefined,
  days: readonly WeatherDay[],
  today: ISODate,
  { frost, hour = 12 }: Pick<OutlookOptions, 'frost' | 'hour'> = {},
): LastFrostEstimate {
  if (monthOf(today) >= 8) return { state: 'over', chancePct: 0, clearUntil: null };

  const risky = frostOutlook(days, today, { frost, hour }).filter(
    (night) => night.level !== 'ground-frost-possible',
  );
  const next = risky[0];
  const known = new Set(days.map((d) => d.date));
  let clearUntil: ISODate | null = null;
  for (let n = 1; n <= NIGHTS_AHEAD; n++) {
    const date = addDays(today, n);
    if (!known.has(date) || (next && next.date <= date)) break;
    clearUntil = date;
  }

  const microclimate = frost?.microclimate ?? 'average';
  const chancePct = chanceOfFrostAfter(stats, microclimate, clearUntil ?? today);
  const base = { chancePct, clearUntil };
  if (next) return { ...base, state: 'expected', next };

  const clearWeek = clearUntil !== null && daysBetween(today, clearUntil) >= NIGHTS_AHEAD;
  const { lastMedian, lastSafe } = frostDates(stats, frost, Number(today.slice(0, 4)));
  if (clearWeek && today >= lastSafe) {
    return { ...base, state: chancePct === 0 ? 'over' : 'probably-over' };
  }
  const likely = chancePct === null ? today < lastMedian : chancePct >= 50;
  return { ...base, state: likely ? 'likely' : 'possible' };
}
