/** Warmth as a crop feels it, added up from what was measured, then the forecast, then a usual year. */
import { addDays, daysBetween, monthOf } from '../dates';
import type { ClimateStats, ISODate, WeatherDay } from '../types';
import { usualTemperature } from './temperature';

/** A crop stands still below `baseC`, and warmth above `capC` does nothing for it. */
export interface Growing {
  baseC: number;
  capC?: number | undefined;
}

/** What to take for the days that nobody can know yet: a usual year, a cool one or a warm one. */
export type YearKind = 'usual' | 'cool' | 'warm';

type Extremes = Pick<WeatherDay, 'tMinC' | 'tMaxC'>;

export interface Warmth {
  /**
   * When a crop has come as far as it does in so many days of a usual year, counted from the
   * start of `from`.
   */
  after: (from: ISODate, days: number, growing: Growing, year?: YearKind) => ISODate;
  /** The same for a sum of degree days. `usualDays` is about how long that takes. */
  reaching: (
    from: ISODate,
    degreeDays: number,
    usualDays: number,
    growing: Growing,
    year?: YearKind,
  ) => ISODate;
  /**
   * How many days a crop takes from `to` for what it does in so many days from `from`, both in a usual
   * year: what takes 60 days from April takes fewer from June.
   */
  sameFrom: (from: ISODate, days: number, to: ISODate, growing: Growing) => number;
  /** How much warmer (+) or cooler the measured days of a period were than usual. Null without any. */
  against: (from: ISODate, to: ISODate) => { diffC: number; days: number } | null;
}

/**
 * Days swing about their mean by about this much, up or down. Without it a cool month would seem to
 * bring no warmth at all, when its better days do. With it the sums of 30 real years come out within
 * a few percent.
 */
const SWING_C = 3;
/** However still a crop stands, it gets a little older every day. */
const LEAST_PER_DAY = 0.05;
/** A guess at temperatures is never let to stretch or shrink a time by more than this. */
const LEAST_SHARE = 0.75;
const MOST_SHARE = 1.5;

/** The degree days of one day: how far its mean is above the base, with both ends kept in bounds. */
export function degreeDays(
  { tMinC, tMaxC }: Extremes,
  { baseC, capC = Infinity }: Growing,
): number {
  const kept = (c: number) => Math.min(Math.max(c, baseC), capC);
  return (kept(tMinC) + kept(tMaxC)) / 2 - baseC;
}

/** Null until the history of the place has loaded, because it says what is usual. */
export function warmthOf(
  days: readonly WeatherDay[],
  climate: ClimateStats | null | undefined,
  today: ISODate,
): Warmth | null {
  const normals = climate?.normals;
  if (!normals) return null;
  const EPOCH = '2000-01-01';
  const numberOf = (date: ISODate) => daysBetween(EPOCH, date);
  const known = new Map(days.map((day) => [numberOf(day.date), day]));
  const now = numberOf(today);

  const usual = new Map<number, Extremes & Record<YearKind, number>>();
  const usualOn = (n: number) => {
    const before = usual.get(n);
    if (before) return before;
    const date = addDays(EPOCH, n);
    const month = monthOf(date) - 1;
    const { tMinC, tMaxC } = usualTemperature(climate, date) as Extremes;
    const cool = normals.coolC?.[month] ?? 0;
    const warm = normals.warmC?.[month] ?? 0;
    const day = { tMinC, tMaxC, usual: 0, cool, warm };
    usual.set(n, day);
    return day;
  };

  const usualGain = (n: number, growing: Growing, year: YearKind) => {
    const { tMinC, tMaxC, [year]: shift } = usualOn(n);
    const gain = (c: number) => degreeDays({ tMinC: tMinC + c, tMaxC: tMaxC + c }, growing);
    return Math.max(LEAST_PER_DAY, (gain(shift - SWING_C) + gain(shift + SWING_C)) / 2);
  };
  const gainOn = (n: number, growing: Growing, year: YearKind) => {
    const day = known.get(n);
    if (day) return Math.max(LEAST_PER_DAY, degreeDays(day, growing));
    return usualGain(n, growing, n < now ? 'usual' : year);
  };

  const neededFor = (start: number, days: number, growing: Growing) => {
    let needed = 0;
    for (let n = 0; n < days; n++) needed += usualGain(start + n, growing, 'usual');
    return needed;
  };
  /** Counts days until they come to a sum, within bounds of how many it usually takes. */
  const count = (needed: number, usualDays: number, gain: (n: number) => number) => {
    const [least, most] = [LEAST_SHARE, MOST_SHARE].map((share) => Math.round(usualDays * share));
    let days = 0;
    let sum = 0;
    while (days < (most as number) && (sum < needed - 1e-6 || days < (least as number))) {
      sum += gain(days);
      days++;
    }
    return days;
  };

  const reaching: Warmth['reaching'] = (from, needed, usualDays, growing, year = 'usual') => {
    const start = numberOf(from);
    return addDays(
      from,
      count(needed, usualDays, (n) => gainOn(start + n, growing, year)),
    );
  };

  return {
    reaching,
    after(from, length, growing, year) {
      return reaching(from, neededFor(numberOf(from), length, growing), length, growing, year);
    },
    sameFrom(from, days, to, growing) {
      const start = numberOf(to);
      const needed = neededFor(numberOf(from), days, growing);
      return count(needed, days, (n) => usualGain(start + n, growing, 'usual'));
    },
    against(from, to) {
      const start = numberOf(from);
      let [sum, count] = [0, 0];
      for (let n = 0; n <= daysBetween(from, to); n++) {
        const day = known.get(start + n);
        if (day?.kind !== 'observed') continue;
        const { tMinC, tMaxC } = usualOn(start + n);
        sum += (day.tMinC + day.tMaxC - tMinC - tMaxC) / 2;
        count++;
      }
      return count > 0 ? { diffC: sum / count, days: count } : null;
    },
  };
}
