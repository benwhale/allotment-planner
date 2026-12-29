/** Days that stand for a growing season on a picture of the plot, one for each part of it. */
import { addDays, daysBetween, laterOf } from '../dates';
import type { GroundPeriod } from '../schedule';
import type { ISODate, MonthDay } from '../types';

export const SEASON_PARTS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type SeasonPart = (typeof SEASON_PARTS)[number];

/**
 * Most of what belongs to that part of the season is in the ground by then, or still is. All four are
 * in one year, because the strip that leads to every other day shows one.
 */
const DAYS: Record<SeasonPart, MonthDay> = {
  spring: '04-20',
  summer: '07-10',
  autumn: '10-05',
  winter: '12-10',
};

export const dayOf = (part: SeasonPart, season: number): ISODate => `${season}-${DAYS[part]}`;

/**
 * The day on which to show a crop: the one that is on the map if the crop is in the ground then,
 * or else the first of the four on which it is. A crop that slips between them gets a day of its
 * own, in the middle of its time in that year.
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
  const start = `${season}-01-01`;
  const first = until > start ? laterOf(from, start) : from;
  return addDays(first, Math.floor(daysBetween(first, until) / 2));
}
