/** What every suggestion of a crop is made from, kept up to date. Undefined while loading. */
import { useEffect, useMemo, useState } from 'react';
import { useCatalogue, useRows } from '@/db';
import { yearOf } from '@/domain/dates';
import type { ReasonNames } from '@/domain/reasons';
import { cropNoun } from '@/domain/schedule';
import { type SuggestInput, storedDraft } from '@/domain/suggest';
import { usePlotRecords } from '@/services/plan';
import { useFrostDates, usePlotTime, useUsualWarmth } from '@/services/weather';

export interface Asked {
  input: SuggestInput;
  /** What the user calls the things that a reason can point at. */
  names: ReasonNames;
}

export function useSuggestInput(): Asked | undefined {
  const { date: today } = usePlotTime();
  const catalogue = useCatalogue();
  const frost = useFrostDates(yearOf(today));
  const warmth = useUsualWarmth();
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
    const input = { crops: catalogue.crops, items, packets, records, frost, today, warmth };
    return {
      input: { ...input, drafted: storedDraft(input) },
      names: {
        crop: (id) => catalogue.crop(id)?.name,
        crops: nounOf,
        tree: nameIn(records.trees),
        area: nameIn(records.areas),
        structure: nameIn(records.structures),
        today,
      },
    };
  }, [catalogue, records, items, packets, frost, today, warmth]);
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
