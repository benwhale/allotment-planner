/** The plantings that the rotation, the soil and the map go by. */
import { useMemo } from 'react';
import { useToday } from '@/app/shell';
import type { Catalogue } from '@/data/crops';
import { useCatalogue, useRows } from '@/db';
import { yearOf } from '@/domain/dates';
import { expectationOf, frostUnderCover, isInBed, withHarvests } from '@/domain/schedule';
import type { Bed, FrostDates, Harvest, ISODate, Planting } from '@/domain/types';
import { useFrostDates } from '@/services/weather';

/**
 * Plantings by what has become of them. A plan that was never carried out and now comes too late is
 * in neither list: it has not grown anywhere, nor will it.
 */
export interface Sorted {
  /** In the ground, now or once, whether or not anyone ticked that it went in. And what failed. */
  been: Planting[];
  /** Still to go in. */
  toCome: Planting[];
}

/** What a planting is judged by. */
export interface Known {
  catalogue: Pick<Catalogue, 'crop' | 'variety'>;
  beds: readonly Pick<Bed, 'id' | 'cover'>[];
  harvests: readonly Harvest[];
  /** The plot's own, before any cover. */
  frost: FrostDates;
  today: ISODate;
}

export function sorted(plantings: readonly Planting[], known: Known): Sorted {
  const { catalogue, beds, harvests, frost, today } = known;
  const lists: Sorted = { been: [], toCome: [] };
  for (const planting of plantings) {
    const crop = catalogue.crop(planting.cropId);
    const cover = beds.find((bed) => bed.id === planting.bedId)?.cover ?? 'open';
    const expected =
      crop &&
      expectationOf(withHarvests(planting, harvests), {
        crop,
        variety: catalogue.variety(planting.cropId, planting.varietyId),
        frost: frostUnderCover(frost, cover),
        today,
      });
    if (expected?.lapsed) continue;
    const isToCome = expected && !planting.failed && !isInBed(expected);
    lists[isToCome ? 'toCome' : 'been'].push(planting);
  }
  return lists;
}

/** Undefined while loading. */
export function useKnown(): Known | undefined {
  const today = useToday();
  const catalogue = useCatalogue();
  const beds = useRows('beds');
  const harvests = useRows('harvests');
  const frost = useFrostDates(yearOf(today));
  return useMemo(
    () => catalogue && beds && harvests && { catalogue, beds, harvests, frost, today },
    [catalogue, beds, harvests, frost, today],
  );
}

/** All of them, or those of one bed. */
export function usePlantings(bedId?: string): Sorted | undefined {
  const known = useKnown();
  const plantings = useRows('plantings');
  return useMemo(() => {
    if (!known || !plantings) return undefined;
    const asked = plantings.filter((p) => bedId === undefined || p.bedId === bedId);
    return sorted(asked, known);
  }, [bedId, known, plantings]);
}
