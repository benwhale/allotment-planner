/** What the suggestions are made from, kept up to date. Undefined while loading. */
import { useEffect, useMemo, useState } from 'react';
import { useToday } from '@/app/shell';
import { useCatalogue, useRows } from '@/db';
import { yearOf } from '@/domain/dates';
import type { ReasonNames } from '@/domain/reasons';
import { cropNoun } from '@/domain/schedule';
import { type FilledGap, gaps, type SuggestInput } from '@/domain/suggest';
import { usePlotRecords } from '@/services/plan';
import { useFrostDates } from '@/services/weather';
import { SOON_DAYS } from './model/today';

export interface Asked {
  input: SuggestInput;
  /** What the user calls the things that a reason can point at. */
  names: ReasonNames;
}

export function useSuggestInput(): Asked | undefined {
  const today = useToday();
  const catalogue = useCatalogue();
  const frost = useFrostDates(yearOf(today));
  const records = usePlotRecords(catalogue);
  const items = useRows('growItems');
  const packets = useRows('seedPackets');
  return useMemo(() => {
    if (!catalogue || !records || !items || !packets) return undefined;
    const nounOf = (id: string) => {
      const crop = catalogue.crop(id);
      return crop && cropNoun(crop);
    };
    const nameIn = (rows: readonly { id: string; name?: string | undefined }[]) => (id: string) =>
      rows.find((row) => row.id === id)?.name;
    return {
      input: { crops: catalogue.crops, items, packets, records, frost, today },
      names: {
        crop: (id) => catalogue.crop(id)?.name,
        crops: nounOf,
        tree: nameIn(records.trees),
        area: nameIn(records.areas),
        structure: nameIn(records.structures),
        today,
      },
    };
  }, [catalogue, records, items, packets, frost, today]);
}

/**
 * The answer to a question that takes a phone a moment to work out. The screen is drawn first, and
 * the last answer stays until there is a new one.
 */
export function useAnswer<T>(
  input: SuggestInput | undefined,
  work: (input: SuggestInput) => T,
): T | undefined {
  const [answer, setAnswer] = useState<{ value: T }>();
  useEffect(() => {
    if (!input) return;
    const timer = setTimeout(() => setAnswer({ value: work(input) }), 0);
    return () => clearTimeout(timer);
  }, [input, work]);
  return answer?.value;
}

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
