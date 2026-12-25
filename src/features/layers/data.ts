/** What the layers read about the beds, joined and kept up to date. Undefined while loading. */
import { useMemo } from 'react';
import { useToday } from '@/app/shell';
import { useCatalogue, useRows } from '@/db';
import { fullLedger, type LedgerLine } from '@/domain/condition';
import { yearOf } from '@/domain/dates';
import type { Bed, FrostDates, ISODate } from '@/domain/types';
import { useMapStore } from '@/map';
import { useFrostDates } from '@/services/weather';
import { type Grown, grownOf, type Known } from './model/grown';

/**
 * The beds on the map and the key above it ask the same at the same moment, and with a few years of
 * crops it takes a while to work out. So the last answer is kept.
 */
let last: { rows: readonly unknown[]; frost: string; all: Grown[] } | undefined;

function joined(plantings: Parameters<typeof grownOf>[0], known: Known): readonly Grown[] {
  const { catalogue, beds, harvests, today } = known;
  const rows = [plantings, catalogue, beds, harvests, today];
  const frost = Object.values(known.frost satisfies FrostDates).join();
  if (last?.frost !== frost || last.rows.some((row, i) => row !== rows[i])) {
    last = { rows, frost, all: grownOf(plantings, known) };
  }
  return last.all;
}

export function useGrown(): readonly Grown[] | undefined {
  const today = useToday();
  const catalogue = useCatalogue();
  const beds = useRows('beds');
  const harvests = useRows('harvests');
  const plantings = useRows('plantings');
  const frost = useFrostDates(yearOf(today));
  return useMemo(
    () =>
      catalogue &&
      beds &&
      harvests &&
      plantings &&
      joined(plantings, { catalogue, beds, harvests, frost, today }),
    [catalogue, beds, harvests, plantings, frost, today],
  );
}

/** What was done to the soil of these beds, with what their crops have to say about it. */
export function useLedger(
  beds: readonly Bed[] | undefined,
  grown: readonly Grown[] | undefined,
): readonly LedgerLine[] | undefined {
  const amendments = useRows('amendments');
  const crops = useCatalogue()?.crop;
  return useMemo(() => {
    if (!beds || !grown || !amendments || !crops) return undefined;
    const plantings = grown.map(({ planting }) => planting);
    return fullLedger({ beds, plantings, amendments, crops });
  }, [beds, grown, amendments, crops]);
}

/** The day that the map shows. */
export function useShownDate(): ISODate {
  const today = useToday();
  return useMapStore((s) => s.date) ?? today;
}
