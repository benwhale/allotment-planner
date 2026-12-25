/** What the layers read about the beds, joined and kept up to date. Undefined while loading. */
import { useMemo } from 'react';
import { useToday } from '@/app/shell';
import { useCatalogue, useRows } from '@/db';
import { yearOf } from '@/domain/dates';
import type { ISODate } from '@/domain/types';
import { useMapStore } from '@/map';
import { useFrostDates } from '@/services/weather';
import { type Grown, grownOf } from './model/grown';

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
      grownOf(plantings, { catalogue, beds, harvests, frost, today }),
    [catalogue, beds, harvests, plantings, frost, today],
  );
}

/** The day that the map shows. */
export function useShownDate(): ISODate {
  const today = useToday();
  return useMapStore((s) => s.date) ?? today;
}
