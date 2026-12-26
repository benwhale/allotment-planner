/** The weather as a gardener asks for it: what it is like out there, tonight's low, and the rain. */
import { addDays, daysBetween } from '../dates';
import { nightLow } from '../frost';
import { formatDay, formatWind } from '../reasons';
import type { FrostSettings, ISODate, WeatherDay, WindUnit } from '../types';
import { NOTABLE_MM, type Timeline } from '../water';
import {
  type Conditions,
  conditionLabels,
  conditionsOf,
  type PlotTime,
  type RainAhead,
} from '../weather';
import { endOfTonight } from './frost-watch';

/** From this hour on, the day that matters is tomorrow. */
const EVENING_HOUR = 18;
/** Rain is worth calling likely from here on, as in the words for watering. */
const LIKELY_PCT = 70;
const LOOK_BACK_DAYS = 7;
/** A forecast that covers less than this of the next two days says too little about them. */
const ENOUGH_HOURS = 36;

const figure = (c: number) => `${Math.round(c) || 0}`.replace('-', '−');
const degrees = (c: number) => `${figure(c)} °C`;

/** 'Gusts up to 31 mph'. Empty when nobody knows. */
export const gustWords = ({ gustKmh }: Pick<WeatherDay, 'gustKmh'>, unit?: WindUnit): string =>
  gustKmh === undefined ? '' : `Gusts up to ${formatWind(gustKmh, unit)}`;

export interface SkyWords {
  conditions: Conditions;
  /** 'Sunny spells, up to 12 °C', and in the evening 'Cloudy tomorrow, up to 9 °C'. */
  day: string;
  /** 'Down to about 3 °C tonight.' Empty when nobody knows. */
  night: string;
  /** Of the same day as `day`: 'Gusts up to 31 mph.' Empty when nobody knows. */
  gusts: string;
}

/** Null when there is no weather for the day. The night is as cold as the frost warning says. */
export function skyWords(
  days: readonly WeatherDay[],
  now: PlotTime,
  frost?: FrostSettings,
  windUnit?: WindUnit,
): SkyWords | null {
  const isEvening = now.hour >= EVENING_HOUR;
  const on = (date: ISODate) => days.find((day) => day.date === date);
  const day = on(isEvening ? addDays(now.date, 1) : now.date);
  if (!day) return null;
  const conditions = conditionsOf(day);
  const night = on(endOfTonight(now));
  const gusts = gustWords(day, windUnit);
  return {
    conditions,
    day: `${conditionLabels[conditions]}${isEvening ? ' tomorrow' : ''}, up to ${degrees(day.tMaxC)}`,
    night: night ? `Down to about ${degrees(nightLow(night, frost))} tonight.` : '',
    gusts: gusts && `${gusts}.`,
  };
}

export interface DayAhead {
  date: ISODate;
  /** 'Tomorrow', 'Sat 26 Dec' */
  name: string;
  conditions: Conditions;
  /** 'Rain, 3 to 7 °C' */
  sky: string;
  /** 'Gusts up to 31 mph'. Empty when nobody knows. */
  gusts: string;
  /** Whole millimetres. 0 on a day that is as good as dry. */
  rainMm: number;
  /** The chance of rain, when it is known and there is any to speak of. */
  probPct: number | undefined;
}

/** The seven days from tomorrow, as far as they are known, each with the night before it. */
export function weekAhead(
  days: readonly WeatherDay[],
  today: ISODate,
  frost?: FrostSettings,
  windUnit?: WindUnit,
): DayAhead[] {
  return Array.from({ length: 7 }, (_, n) => addDays(today, n + 1)).flatMap((date, n) => {
    const day = days.find((d) => d.date === date);
    if (!day) return [];
    const conditions = conditionsOf(day);
    const isDry = day.rainMm < NOTABLE_MM;
    const low = Math.min(nightLow(day, frost), day.tMaxC);
    return [
      {
        date,
        name: n === 0 ? 'Tomorrow' : formatDay(date),
        conditions,
        sky: `${conditionLabels[conditions]}, ${figure(low)} to ${degrees(day.tMaxC)}`,
        gusts: gustWords(day, windUnit),
        rainMm: isDry ? 0 : Math.max(1, Math.round(day.rainMm)),
        probPct: isDry || day.rainProb === undefined ? undefined : Math.round(day.rainProb),
      },
    ];
  });
}

/** What fell and what went in the last seven days, in whole millimetres. */
export function weekOfWater({ days, todayIndex }: Pick<Timeline, 'days' | 'todayIndex'>): {
  rainMm: number;
  lostMm: number;
} {
  const week = days.slice(Math.max(0, todayIndex + 1 - LOOK_BACK_DAYS), todayIndex + 1);
  const sum = (of: (day: (typeof week)[number]) => number) =>
    Math.round(week.reduce((total, day) => total + of(day), 0));
  return { rainMm: sum((day) => day.fallenMm), lostMm: sum((day) => day.et0Mm) };
}

/** '9 mm of rain in the last 7 days.' */
export const rainPastWords = (mm: number): string =>
  mm < NOTABLE_MM
    ? `No rain in the last ${LOOK_BACK_DAYS} days.`
    : `${Math.round(mm)} mm of rain in the last ${LOOK_BACK_DAYS} days.`;

/**
 * 'About 4 mm is likely in the next two days, starting tomorrow afternoon (80%).' Empty when the
 * forecast does not reach far enough to say.
 */
export function rainAheadWords(ahead: RainAhead, now: PlotTime): string {
  const { mm, probPct, startsAt, hoursKnown } = ahead;
  if (hoursKnown < ENOUGH_HOURS) return '';
  if (mm < NOTABLE_MM) return 'None is expected in the next two days.';
  const start = startsAt ? `, starting ${momentWords(startsAt, now)}` : '';
  const chance = probPct === undefined ? '' : ` (${Math.round(probPct)}%)`;
  const how = probPct === undefined ? 'expected' : probPct >= LIKELY_PCT ? 'likely' : 'possible';
  return `About ${Math.max(1, Math.round(mm))} mm is ${how} in the next two days${start}${chance}.`;
}

/** 'now', 'this afternoon', 'tonight', 'tomorrow morning', 'on Sat 26 Dec in the evening' */
export function momentWords(at: PlotTime, now: PlotTime): string {
  if (at.date === now.date && at.hour <= now.hour) return 'now';
  const days = daysBetween(now.date, at.date);
  if (at.hour < 5) {
    // The small hours belong to the night before.
    const night = days - 1;
    if (night < 0) return 'before dawn';
    return night === 0
      ? 'tonight'
      : night === 1
        ? 'tomorrow night'
        : `on the night of ${formatDay(addDays(at.date, -1))}`;
  }
  const part = at.hour < 12 ? 'morning' : at.hour < 18 ? 'afternoon' : 'evening';
  if (days === 0) return `this ${part}`;
  return days === 1 ? `tomorrow ${part}` : `on ${formatDay(at.date)} in the ${part}`;
}
