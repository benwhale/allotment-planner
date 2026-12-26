import { useMemo } from 'react';
import type { MapSource } from '@/app/extensions';
import { useCatalogue, useRows } from '@/db';
import { conditionOf, fullLedger } from '@/domain/condition';
import type { Amendment, Bed, ISODate } from '@/domain/types';
import { type AdvisedBedWater, stateOn, thirstOn } from '@/domain/water';
import { usePlantings } from '@/services/rotation';
import { usePlotWater } from '@/services/water';

type Looks = ReturnType<MapSource['useLooks']>;
type BedLook = NonNullable<Looks['beds']>[string];

/** How the map draws a bed on a date: how wet it is, whether to water it, and what is on and in it. */
export function bedLook(
  bed: Bed,
  water: AdvisedBedWater | undefined,
  ledger: readonly Amendment[],
  date: ISODate,
): BedLook {
  const { cover, mulch, manured, weedy } = conditionOf(bed, ledger, date);
  const moisture = water && stateOn(water, date);
  const needsWater = water && thirstOn(water, date);
  return {
    ...(moisture && { moisture }),
    ...(needsWater && { needsWater }),
    cover,
    mulch,
    manured,
    weedy,
    spoken: cover === 'open' ? [] : ['covered'],
  };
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
