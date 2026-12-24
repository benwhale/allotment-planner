import { useMemo } from 'react';
import type { MapSource } from '@/app/extensions';
import { useRows } from '@/db';
import { conditionOf } from '@/domain/condition';
import type { Amendment, Bed, ISODate } from '@/domain/types';
import { type BedWater, stateOn } from '@/domain/water';
import { usePlotWater } from '@/services/water';
import { waterWords } from '@/ui/Water';

type Looks = ReturnType<MapSource['useLooks']>;
type BedLook = NonNullable<Looks['beds']>[string];

/** How the map draws a bed on a date: how wet it is, and what is on it and in it. */
export function bedLook(
  bed: Bed,
  water: BedWater | undefined,
  amendments: readonly Amendment[],
  date: ISODate,
): BedLook {
  const { cover, mulch, manured, weedy } = conditionOf(bed, amendments, date);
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
  const { beds } = layout;
  return useMemo(
    () =>
      amendments
        ? {
            beds: Object.fromEntries(
              beds.map((bed) => [bed.id, bedLook(bed, water.get(bed.id), amendments, date)]),
            ),
          }
        : {},
    [beds, water, amendments, date],
  );
};
