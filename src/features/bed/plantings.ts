/** The plantings that the rotation, the soil and the map go by. */
import { useMemo } from 'react';
import { useToday } from '@/app/shell';
import type { Catalogue } from '@/data/crops';
import { useCatalogue, useRows } from '@/db';
import { yearOf } from '@/domain/dates';
import { wentInOn } from '@/domain/rotation';
import { expectationOf, frostUnderCover, withHarvests } from '@/domain/schedule';
import type { Bed, FrostDates, Harvest, ISODate, Planting } from '@/domain/types';
import { useFrostDates } from '@/services/weather';

interface Known {
  catalogue: Pick<Catalogue, 'crop' | 'variety'>;
  beds: readonly Pick<Bed, 'id' | 'cover'>[];
  harvests: readonly Harvest[];
  frost: FrostDates;
  today: ISODate;
}

/** Leaves out what was never started and now comes too late: it has not grown here, nor will it. */
export function withoutLapsed(plantings: readonly Planting[], known: Known): Planting[] {
  const { catalogue, beds, harvests, frost, today } = known;
  return plantings.filter((planting) => {
    const crop = catalogue.crop(planting.cropId);
    if (!crop) return true;
    const cover = beds.find((bed) => bed.id === planting.bedId)?.cover ?? 'open';
    return !expectationOf(withHarvests(planting, harvests), {
      crop,
      variety: catalogue.variety(planting.cropId, planting.varietyId),
      frost: frostUnderCover(frost, cover),
      today,
    }).lapsed;
  });
}

export function usePlantings(): Planting[] | undefined {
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
      withoutLapsed(plantings, { catalogue, beds, harvests, frost, today }),
    [catalogue, beds, harvests, plantings, frost, today],
  );
}

/** It has a day to go in, and has not gone in. */
export const isToCome = (planting: Planting): boolean => {
  const { plan, actual, failed } = planting;
  const hasDay = Boolean(plan.plantOut ?? plan.sowDirect);
  return hasDay && !failed && !actual.clear && !wentInOn(planting);
};
