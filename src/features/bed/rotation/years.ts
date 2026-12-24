import { type BedHistory, type HistoryCrop, rotationRules } from '@/domain/rotation';
import type { RotationGroup } from '@/domain/types';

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

/** The groups that should not be back next season yet, and the first year they can be. */
export function groupsToWait(
  history: BedHistory,
  season: number,
): { group: RotationGroup; backIn: number }[] {
  const grown = history.filter((h) => h.year <= season);
  return typedEntries(rotationRules)
    .flatMap(([group, { minGapYears }]) => {
      const latest = grown.find((h) => h.groups.includes(group));
      return latest ? { group, backIn: latest.year + minGapYears } : [];
    })
    .filter(({ backIn }) => backIn > season + 1)
    .sort((a, b) => b.backIn - a.backIn);
}

const typedEntries = <K extends string, V>(record: Partial<Record<K, V>>) =>
  Object.entries(record) as [K, V][];
