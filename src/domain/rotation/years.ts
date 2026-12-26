/** The seasons of a bed side by side, and which families do better in another one for now. */
import type { ISODate, RotationGroup } from '../types';
import { rotationRules } from './check';
import { seasonAfter } from './ground';
import { type BedHistory, type HistoryCrop, yearsOf } from './history';

const YEARS_SHOWN = 5;

export interface YearRow {
  year: number;
  /** What grew, by group and in the order it was grown. Empty when nothing is written down. */
  groups: { group: RotationGroup; crops: HistoryCrop[] }[];
}

/**
 * The last five seasons and any that are planned, newest first. It starts at the first one on
 * record: before that nothing is known, which is not the same as nothing having grown.
 */
export function yearRows(history: BedHistory, season: number): YearRow[] {
  const known = history.map((h) => h.year);
  if (known.length === 0) return [];
  const last = Math.max(season, ...known);
  const first = Math.max(season - YEARS_SHOWN + 1, Math.min(...known));
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const year = last - i;
    const { groups = [], crops = [] } = history.find((h) => h.year === year) ?? {};
    return {
      year,
      groups: groups.map((group) => ({ group, crops: crops.filter((c) => c.group === group) })),
    };
  });
}

/** The first season that anything is on record for. What is only planned for a later one is not. */
export const recordStart = (rows: readonly YearRow[], season: number): number | undefined =>
  rows.findLast(({ year, groups }) => year <= season && groups.length > 0)?.year;

/**
 * The groups that were a main crop here lately, and the first year they are better back. That goes
 * by the season that something planted today would be for: this year's until August, and then the
 * next. One that is in the bed for that season has `hereIn`: more of it can go beside it until then.
 */
export function groupsToWait(
  history: BedHistory,
  today: ISODate,
): { group: RotationGroup; backIn: number; hereIn?: number }[] {
  const season = seasonAfter(today);
  return typedEntries(rotationRules)
    .flatMap(([group, { minGapYears }]) => {
      const [latest] = yearsOf(history, group);
      return latest === undefined
        ? []
        : { group, backIn: latest + minGapYears, ...(latest >= season && { hereIn: latest }) };
    })
    .filter(({ backIn }) => backIn > season)
    .sort((a, b) => b.backIn - a.backIn);
}

const typedEntries = <K extends string, V>(record: Partial<Record<K, V>>) =>
  Object.entries(record) as [K, V][];
