import { useMemo } from 'react';
import { useCatalogue, useRow, useRowsWhere } from '@/db';
import { fullLedger } from '@/domain/condition';
import type { Amendment, Crop } from '@/domain/types';
import { usePlantings } from '@/services/rotation';

/**
 * A bed's ledger, twice over: the lines that were written down, which can be changed, and those
 * together with what the plantings say about the soil, which the badges and rules go by.
 */
export function useLedger(
  bedId: string,
): { written: Amendment[]; full: Amendment[]; next: Crop[] } | undefined {
  const bed = useRow('beds', bedId);
  const written = useRowsWhere('amendments', 'bedId', bedId);
  const sorted = usePlantings(bedId);
  const catalogue = useCatalogue();
  return useMemo(() => {
    if (!bed || !written || !sorted || !catalogue) return undefined;
    const { been, toCome } = sorted;
    const plantings = [...been, ...toCome];
    return {
      written,
      full: fullLedger({ beds: [bed], plantings, amendments: written, crops: catalogue.crop }),
      next: toCome.flatMap((p) => catalogue.crop(p.cropId) ?? []),
    };
  }, [bed, written, sorted, catalogue]);
}
