import { useMemo } from 'react';
import { useCatalogue, useRow, useRowsWhere } from '@/db';
import { fullLedger } from '@/domain/condition';
import { wentInOn } from '@/domain/rotation';
import type { Amendment, Crop } from '@/domain/types';

/**
 * A bed's ledger, twice over: the lines that were written down, which can be changed, and those
 * together with what the plantings say about the soil, which the badges and rules go by.
 */
export function useLedger(
  bedId: string,
): { written: Amendment[]; full: Amendment[]; next: Crop[] } | undefined {
  const bed = useRow('beds', bedId);
  const written = useRowsWhere('amendments', 'bedId', bedId);
  const plantings = useRowsWhere('plantings', 'bedId', bedId);
  const catalogue = useCatalogue();
  return useMemo(() => {
    if (!bed || !written || !plantings || !catalogue) return undefined;
    /** Planned for this bed, and not in the ground yet. */
    const next = plantings.filter((p) => !p.failed && !p.actual.clear && !wentInOn(p));
    return {
      written,
      full: fullLedger({ beds: [bed], plantings, amendments: written, crops: catalogue.crop }),
      next: next.flatMap((p) => catalogue.crop(p.cropId) ?? []),
    };
  }, [bed, written, plantings, catalogue]);
}
