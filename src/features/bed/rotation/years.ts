import { type BedHistory, type HistoryCrop, rotationRules, seasonAfter } from '@/domain/rotation';
import type { ISODate, RotationGroup } from '@/domain/types';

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

/**
 * The groups that it is too soon for, and the first year they can be back. That goes by the season
 * that something planted today would be for: this year's until August, and then the next.
 */
export function groupsToWait(
  history: BedHistory,
  today: ISODate,
): { group: RotationGroup; backIn: number }[] {
  // Not what is only planned: that can still change.
  const isIn = ({ from }: HistoryCrop) => from === null || from <= today;
  return typedEntries(rotationRules)
    .flatMap(([group, { minGapYears }]) => {
      const latest = history.find((h) => h.crops.some((c) => c.group === group && isIn(c)));
      return latest ? { group, backIn: latest.year + minGapYears } : [];
    })
    .filter(({ backIn }) => backIn > seasonAfter(today))
    .sort((a, b) => b.backIn - a.backIn);
}

const typedEntries = <K extends string, V>(record: Partial<Record<K, V>>) =>
  Object.entries(record) as [K, V][];
