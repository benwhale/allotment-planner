import { useMemo } from 'react';
import type { MapSource } from '@/app/extensions';
import { useCatalogue, useRows } from '@/db';
import { conditionOf, fullLedger } from '@/domain/condition';
import type { Amendment, Bed, ISODate } from '@/domain/types';
import { type BedWater, stateOn } from '@/domain/water';
import { usePlotWater } from '@/services/water';
import { waterWords } from '@/ui/Water';
import { usePlantings } from './plantings';

type Looks = ReturnType<MapSource['useLooks']>;
type BedLook = NonNullable<Looks['beds']>[string];

/** How the map draws a bed on a date: how wet it is, and what is on it and in it. */
export function bedLook(
  bed: Bed,
  water: BedWater | undefined,
  ledger: readonly Amendment[],
  date: ISODate,
): BedLook {
  const { cover, mulch, manured, weedy } = conditionOf(bed, ledger, date);
  const moisture = water && stateOn(water, date);
  const spoken = [
    // Nobody waters an empty bed, so how wet it is can be seen but need not be said.
    ...(moisture && water.plantings.length > 0 ? [waterWords[moisture].toLowerCase()] : []),
    ...(cover !== 'open' ? ['covered'] : []),
  ];
  return { ...(moisture ? { moisture } : {}), cover, mulch, manured, weedy, spoken };
}

export const useBedLooks: MapSource['useLooks'] = (layout, date) => {
  const { beds: water } = usePlotWater();
  const amendments = useRows('amendments');
  const sorted = usePlantings();
  const crops = useCatalogue()?.crop;
  const { beds } = layout;
  const ledger = useMemo(() => {
    if (!amendments || !sorted || !crops) return undefined;
    const plantings = [...sorted.been, ...sorted.toCome];
    return fullLedger({ beds, plantings, amendments, crops });
  }, [beds, sorted, amendments, crops]);
  return useMemo(
    () =>
      ledger
        ? {
            beds: Object.fromEntries(
              beds.map((bed) => [bed.id, bedLook(bed, water.get(bed.id), ledger, date)]),
            ),
          }
        : {},
    [beds, water, ledger, date],
  );
};
