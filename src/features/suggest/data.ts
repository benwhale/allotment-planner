/** What the screens about free ground read. */
import { type FilledGap, gaps, type SuggestInput } from '@/domain/suggest';
import { SOON_DAYS } from './model/today';

export { type Asked, useAnswer, useSuggestInput } from '@/services/suggest';

/**
 * Today shows all of its cards at once, so this one is worked out before the page is drawn. That takes
 * about a tenth of a second, and only once for the same records.
 */
let last: { rows: readonly unknown[]; found: FilledGap[] } | undefined;

export function gapsSoon(input: SuggestInput): readonly FilledGap[] {
  const { records, crops, items, packets, frost, today } = input;
  const { plot, beds, trees, areas, structures, plantings, harvests, amendments, problemLogs } =
    records;
  const rows = [
    ...[plot, beds, trees, areas, structures, plantings, harvests, amendments, problemLogs],
    ...[crops, items, packets, today, ...Object.values(frost)],
  ];
  if (!last || rows.length !== last.rows.length || rows.some((row, i) => row !== last?.rows[i])) {
    last = { rows, found: gaps(input, { withinDays: SOON_DAYS }) };
  }
  return last.found;
}
