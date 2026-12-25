/** Which plant families a bed has on a day and in the season around it, and which it had before. */
import { daysBetween, yearOf } from '@/domain/dates';
import {
  bedHistory,
  type HistoryCrop,
  type RotationContext,
  rotationGroups,
} from '@/domain/rotation';
import type { ISODate, RotationGroup } from '@/domain/types';

export interface Families {
  /** Garlic that went in in autumn is of the next season, so not every bed is in the same one. */
  season: number;
  /** Each once, in the order in which they went in. */
  now: readonly RotationGroup[];
  /** In the season before that. What still stands is in `now` and not here. */
  before: readonly RotationGroup[];
}

export function familiesOn(bedId: string, ctx: RotationContext, date: ISODate): Families {
  const year = yearOf(date);
  const history = bedHistory(bedId, ctx, year + 1);
  const seasonsOf = (crop: HistoryCrop) =>
    history.filter(({ crops }) => crops.includes(crop)).map((h) => h.year);
  const firstSeason = (crop: HistoryCrop) => Math.min(...seasonsOf(crop));
  const isThere = (crop: HistoryCrop) => {
    const { from, to, failed, greenManure } = crop;
    if (failed || from === null || from > date) return false;
    if (to !== null) return to > date;
    // Nobody knows when it goes. What stays has every season to come.
    return greenManure ? daysBetween(from, date) < 365 : year <= Math.max(...seasonsOf(crop));
  };

  const standing = new Set(history.flatMap(({ crops }) => crops.filter(isThere)));
  const season = Math.max(year, ...[...standing].map(firstSeason));
  const cropsOf = (wanted: number) => history.find((h) => h.year === wanted)?.crops ?? [];
  const now = [...new Set([...standing, ...cropsOf(season)])];
  const before = cropsOf(season - 1).filter((crop) => !standing.has(crop));
  return { season, now: groupsOf(now), before: groupsOf(before) };
}

const groupsOf = (crops: readonly HistoryCrop[]): RotationGroup[] => {
  const inOrder = crops.toSorted((a, b) => (a.from ?? '').localeCompare(b.from ?? ''));
  return [...new Set(inOrder.map(({ group }) => group))];
};

/** 'B L' */
export const lettersOf = (groups: readonly RotationGroup[]): string =>
  groups.map((group) => rotationGroups[group].letter).join(' ');

/** 'Brassicas, Legumes' */
export const namesOf = (groups: readonly RotationGroup[]): string =>
  groups.map((group) => rotationGroups[group].name).join(', ');

/** The families in the order of the design's table, each once. */
export function presentIn(beds: readonly (readonly RotationGroup[])[]): RotationGroup[] {
  const found = new Set(beds.flat());
  return (Object.keys(rotationGroups) as RotationGroup[]).filter((group) => found.has(group));
}

/** What a list says of a bed: 'Brassicas in 2026. Alliums in 2025'. */
export function familyWords({ season, now, before }: Families): string {
  const inSeason = (groups: readonly RotationGroup[], year: number) =>
    groups.length > 0 ? [`${namesOf(groups)} in ${year}`] : [];
  const known = [...inSeason(now, season), ...inSeason(before, season - 1)];
  return known.length > 0 ? known.join('. ') : 'Nothing written down';
}
