import { useMemo } from 'react';
import { useCatalogue, useRow, useRows, useRowsWhere } from '@/db';
import { fullLedger } from '@/domain/condition';
import type { Amendment, Bed, Crop } from '@/domain/types';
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

/** For several beds: by the id of each, all that is known about its soil, and what is to go in it. */
export function useLedgers(
  beds: readonly Bed[],
): ReadonlyMap<string, { written: Amendment[]; full: Amendment[]; next: Crop[] }> | undefined {
  const written = useRows('amendments');
  const sorted = usePlantings();
  const catalogue = useCatalogue();
  return useMemo(() => {
    if (!written || !sorted || !catalogue) return undefined;
    return new Map(
      beds.map((bed) => {
        const isHere = ({ bedId }: { bedId?: string | null | undefined }) => bedId === bed.id;
        const [been, toCome] = [sorted.been.filter(isHere), sorted.toCome.filter(isHere)];
        const plantings = [...been, ...toCome];
        const amendments = written.filter(isHere);
        const full = fullLedger({ beds: [bed], plantings, amendments, crops: catalogue.crop });
        const next = toCome.flatMap((p) => catalogue.crop(p.cropId) ?? []);
        return [bed.id, { written: amendments, full, next }];
      }),
    );
  }, [beds, written, sorted, catalogue]);
}
