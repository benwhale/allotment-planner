/** What the seed box reads, kept up to date. Undefined while loading. */
import { useMemo } from 'react';
import { useToday } from '@/app/shell';
import type { Catalogue } from '@/data/crops';
import { db, type EditHistoryEntry, shared, useCatalogue, useRows } from '@/db';
import { yearOf } from '@/domain/dates';
import type { Changed, SeedBox } from '@/domain/seeds';
import type { Bed, Planting } from '@/domain/types';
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

/** The latest changes to the records, the last one first. */
export const useLatestSteps = shared(['editHistory'], () =>
  db.editHistory.orderBy('id').reverse().limit(10).toArray(),
);

/** What a step did to plantings. */
export const plantingsIn = ({ before, after }: EditHistoryEntry): Changed[] =>
  after.flatMap(({ table, id, row }) => {
    if (table !== 'plantings') return [];
    const old = before.find((other) => other.table === table && other.id === id);
    return { before: (old?.row ?? null) as Planting | null, after: row as Planting | null };
  });
