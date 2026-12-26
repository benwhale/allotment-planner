/** Frost dates for a year, from the place's history, the plot's microclimate and the user's own dates. */
import { addDays, onYear } from '../dates';
import type { ClimateStats, FrostDates, FrostSettings, ISODate, MonthDay } from '../types';
import { percentile } from './percentile';

export type Microclimate = FrostSettings['microclimate'];

/**
 * How a plot differs from the few kilometres around it (research 03 §4.3). A weather model cannot
 * see a hollow that cold air drains into, or the warmth a town keeps overnight.
 */
export const microclimates: Record<
  Microclimate,
  { springDays: number; autumnDays: number; tempC: number }
> = {
  'frost-pocket': { springDays: 12, autumnDays: -12, tempC: -2 },
  average: { springDays: 0, autumnDays: 0, tempC: 0 },
  sheltered: { springDays: -6, autumnDays: 6, tempC: 1 },
};

/**
 * Dates for inland lowland Britain, used until the place's own history has loaded: the mid May and
 * mid October that growers' calendars go by, with air frosts to match (research 03 §4.2).
 */
const ukDefaults: Record<Exclude<keyof FrostDates, 'source' | 'years'>, MonthDay> = {
  lastMedian: '04-25',
  lastSafe: '05-08',
  lastGrassSafe: '05-15',
  firstSafe: '10-15',
  firstMedian: '10-31',
};

/**
 * How much sooner the ground freezes than the air in autumn: 11 October against 25 to 29 October
 * in the Midlands, in one year out of ten (research 03 §4.2). The history keeps only air frosts.
 */
const GROUND_FROST_LEAD_DAYS = 14;

/** A year that ends without an air frost is taken to have had none on the ground either. */
const groundFrostBefore = (air: ISODate): ISODate =>
  air.endsWith('-12-31') ? air : addDays(air, -GROUND_FROST_LEAD_DAYS);

export interface FrostRange {
  earliest: ISODate;
  /** One year in ten is earlier than this. */
  early: ISODate;
  median: ISODate;
  /** One year in ten is later than this. */
  late: ISODate;
  latest: ISODate;
  /** The date in every year that had one, earliest first. */
  dates: ISODate[];
}

export interface FrostRanges {
  years: number;
  /** Last air frost of spring. */
  last: FrostRange;
  /** Last night cold enough for frost on the grass. */
  lastGrass: FrostRange;
  /** First air frost of autumn. */
  first: FrostRange;
}

/** Day of a 365-day year to a date, kept within the year. */
function dateOn(day: number, year: number): ISODate {
  const within = Math.min(365, Math.max(1, Math.round(day)));
  return onYear(addDays('2001-01-01', within - 1).slice(5), year);
}

const earlier = (a: ISODate, b: ISODate) => (a <= b ? a : b);

/** A spring without frost counts as a very early one, and an autumn without frost as a late one. */
const NO_SPRING_FROST = 1;
const NO_AUTUMN_FROST = 365;

function rangeOf(
  days: readonly (number | null)[],
  whenNone: number,
  shift: number,
  year: number,
): FrostRange {
  const counted = days.map((day) => day ?? whenNone);
  const at = (share: number) => dateOn(percentile(counted, share) + shift, year);
  const had = days.filter((day) => day !== null).sort((a, b) => a - b);
  return {
    earliest: at(0),
    early: at(0.1),
    median: at(0.5),
    late: at(0.9),
    latest: at(1),
    dates: had.map((day) => dateOn(day + shift, year)),
  };
}

const hasHistory = (stats: ClimateStats | null | undefined): stats is ClimateStats =>
  Boolean(stats && stats.lastFrostDoy.length > 0);

/** The spread of frost dates over the years on record. Null until the history has loaded. */
export function frostRanges(
  stats: ClimateStats | null | undefined,
  microclimate: Microclimate,
  year: number,
): FrostRanges | null {
  if (!hasHistory(stats)) return null;
  const shift = microclimates[microclimate];
  return {
    years: stats.years,
    last: rangeOf(stats.lastFrostDoy, NO_SPRING_FROST, shift.springDays, year),
    lastGrass: rangeOf(stats.lastGrassFrostDoy, NO_SPRING_FROST, shift.springDays, year),
    first: rangeOf(stats.firstFrostDoy, NO_AUTUMN_FROST, shift.autumnDays, year),
  };
}

/**
 * The dates that planning uses. 'Safe' means that nine years in ten had no frost after it.
 *
 * The user's own last frost date replaces both safe dates: if they say 10 May is safe, tender crops
 * go out from 10 May. The usual (median) date only ever moves earlier with it. Their own first frost
 * date likewise stands for both dates of autumn.
 */
export function frostDates(
  stats: ClimateStats | null | undefined,
  settings: FrostSettings | undefined,
  year: number,
): FrostDates {
  const microclimate = settings?.microclimate ?? 'average';
  const ranges = frostRanges(stats, microclimate, year);
  const shift = microclimates[microclimate];
  const fallback = (key: keyof typeof ukDefaults, days: number) =>
    addDays(onYear(ukDefaults[key], year), days);

  const computed: FrostDates = ranges
    ? {
        lastMedian: ranges.last.median,
        lastSafe: ranges.last.late,
        lastGrassSafe: ranges.lastGrass.late,
        firstSafe: groundFrostBefore(ranges.first.early),
        firstMedian: ranges.first.median,
        source: 'computed',
        years: ranges.years,
      }
    : {
        lastMedian: fallback('lastMedian', shift.springDays),
        lastSafe: fallback('lastSafe', shift.springDays),
        lastGrassSafe: fallback('lastGrassSafe', shift.springDays),
        firstSafe: fallback('firstSafe', shift.autumnDays),
        firstMedian: fallback('firstMedian', shift.autumnDays),
        source: 'default',
      };

  const { lastFrost, firstFrost } = settings?.override ?? {};
  if (!lastFrost && !firstFrost) return computed;
  const own = lastFrost ? onYear(lastFrost, year) : undefined;
  return {
    ...computed,
    ...(own
      ? {
          lastMedian: earlier(own, computed.lastMedian),
          lastSafe: own,
          lastGrassSafe: own,
        }
      : {}),
    ...(firstFrost
      ? { firstSafe: onYear(firstFrost, year), firstMedian: onYear(firstFrost, year) }
      : {}),
    source: 'override',
  };
}

/** Share of past years, 0 to 100, with an air frost after a date in spring. Null without history. */
export function chanceOfFrostAfter(
  stats: ClimateStats | null | undefined,
  microclimate: Microclimate,
  date: ISODate,
): number | null {
  if (!hasHistory(stats)) return null;
  const year = Number(date.slice(0, 4));
  const shift = microclimates[microclimate].springDays;
  const later = stats.lastFrostDoy.filter(
    (day) => day !== null && dateOn(day + shift, year) > date,
  );
  return Math.round((later.length / stats.lastFrostDoy.length) * 100);
}
