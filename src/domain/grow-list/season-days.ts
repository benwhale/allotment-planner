/** The four days that stand for a growing season on a picture of the plot, one for each part of it. */
import { addDays, daysBetween, monthOf, yearOf } from '../dates';
import type { GroundPeriod } from '../schedule';
import type { ISODate, MonthDay } from '../types';

export const SEASON_PARTS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type SeasonPart = (typeof SEASON_PARTS)[number];

export const SEASON_NAMES: Readonly<Record<SeasonPart, string>> = {
  spring: 'Spring',
  summer: 'Summer',
  autumn: 'Autumn',
  winter: 'Winter',
};

/** Most of what belongs to that part of the season is in the ground by then, or still is. */
const DAYS: Record<SeasonPart, MonthDay> = {
  spring: '04-20',
  summer: '07-10',
  autumn: '10-05',
  winter: '01-10',
};

/** The winter of a season comes after it, when its kale still stands. */
export const dayOf = (part: SeasonPart, season: number): ISODate =>
  `${part === 'winter' ? season + 1 : season}-${DAYS[part]}`;

/** Which part of a season a day is in, or null when it is in none of them. */
export function partOf(date: ISODate, season: number): SeasonPart | null {
  const month = monthOf(date);
  const part = SEASON_PARTS[Math.floor(((month + 9) % 12) / 3)] as SeasonPart;
  return yearOf(date) === (part === 'winter' && month < 3 ? season + 1 : season) ? part : null;
}

/**
 * The day on which to show a crop: the one that is on the map if the crop is in the ground then,
 * or else the first of the four on which it is. A crop that slips between them gets a day of its
 * own, in the middle of its time.
 */
export function dayFor(
  { from, until }: Pick<GroundPeriod, 'from' | 'until'>,
  season: number,
  shown: ISODate,
): ISODate {
  const isThere = (day: ISODate) => (from ?? day) <= day && (until === null || day < until);
  const day = [shown, ...SEASON_PARTS.map((part) => dayOf(part, season))].find(isThere);
  if (day) return day;
  if (!from || !until) return from ?? shown;
  return addDays(from, Math.floor(daysBetween(from, until) / 2));
}
