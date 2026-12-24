import { useMemo } from 'react';
import { useCatalogue, useRow, useRowsWhere } from '@/db';
import { fullLedger } from '@/domain/condition';
import type { Amendment, Crop } from '@/domain/types';
import { isToCome, usePlantings } from '../plantings';

/**
 * A bed's ledger, twice over: the lines that were written down, which can be changed, and those
 * together with what the plantings say about the soil, which the badges and rules go by.
 */
export function useLedger(
  bedId: string,
): { written: Amendment[]; full: Amendment[]; next: Crop[] } | undefined {
  const bed = useRow('beds', bedId);
  const written = useRowsWhere('amendments', 'bedId', bedId);
  const all = usePlantings();
  const catalogue = useCatalogue();
  return useMemo(() => {
    if (!bed || !written || !all || !catalogue) return undefined;
    const plantings = all.filter((p) => p.bedId === bed.id);
    return {
      written,
      full: fullLedger({ beds: [bed], plantings, amendments: written, crops: catalogue.crop }),
      next: plantings.filter(isToCome).flatMap((p) => catalogue.crop(p.cropId) ?? []),
    };
  }, [bed, written, all, catalogue]);
}
