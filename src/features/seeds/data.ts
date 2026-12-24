/** What the seed box reads, kept up to date. Undefined while loading. */
import { useMemo } from 'react';
import { useToday } from '@/app/shell';
import type { Catalogue } from '@/data/crops';
import { useCatalogue, useRows } from '@/db';
import { yearOf } from '@/domain/dates';
import type { SeedBox } from '@/domain/seeds';
import type { Bed } from '@/domain/types';
import { useFrostDates } from '@/services/weather';

/** The packets, and everything that they are judged by. */
export interface Box extends SeedBox {
  catalogue: Catalogue;
  beds: readonly Bed[];
}

export function useSeedBox(): Box | undefined {
  const today = useToday();
  const catalogue = useCatalogue();
  const frost = useFrostDates(yearOf(today));
  const packets = useRows('seedPackets');
  const plantings = useRows('plantings');
  const growItems = useRows('growItems');
  const beds = useRows('beds');
  const taskStates = useRows('taskStates');
  return useMemo(
    () =>
      catalogue &&
      packets &&
      plantings &&
      growItems &&
      beds &&
      taskStates && {
        catalogue,
        crops: catalogue.crop,
        packets,
        plantings,
        growItems,
        beds,
        taskStates,
        frost,
        today,
      },
    [catalogue, packets, plantings, growItems, beds, taskStates, frost, today],
  );
}
