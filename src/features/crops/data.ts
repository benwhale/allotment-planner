/** What the crop screens read, kept up to date. Undefined while loading. */
import { useMemo } from 'react';
import { useToday } from '@/app/shell';
import type { Catalogue } from '@/data/crops';
import { useCatalogue, useRows } from '@/db';
import { yearOf } from '@/domain/dates';
import type { CustomCrop, CustomVariety, FrostDates, ISODate } from '@/domain/types';
import { useFrostDates } from '@/services/weather';
import type { Records } from './model/beds';

/** Every crop, and what decides when each of them can be started. */
export interface Library {
  catalogue: Catalogue;
  frost: FrostDates;
  today: ISODate;
}

export function useLibrary(): Library | undefined {
  const today = useToday();
  const catalogue = useCatalogue();
  const frost = useFrostDates(yearOf(today));
  return useMemo(() => catalogue && { catalogue, frost, today }, [catalogue, frost, today]);
}

/** What is on record about the beds, to say which of them suits a crop. */
export function useRecords(catalogue: Catalogue): Records | undefined {
  const beds = useRows('beds');
  const plantings = useRows('plantings');
  const harvests = useRows('harvests');
  const amendments = useRows('amendments');
  const problemLogs = useRows('problemLogs');
  return useMemo(
    () =>
      beds &&
      plantings &&
      harvests &&
      amendments &&
      problemLogs && {
        beds,
        plantings,
        harvests,
        amendments,
        problemLogs,
        crop: catalogue.crop,
        variety: catalogue.variety,
      },
    [catalogue, beds, plantings, harvests, amendments, problemLogs],
  );
}

/** The user's own crop with this id: null when it is one of the app's. */
export function useOwnCrop(cropId: string | undefined): CustomCrop | null | undefined {
  const rows = useRows('customCrops');
  return rows && (rows.find(({ crop }) => crop.id === cropId) ?? null);
}

/** The varieties of a crop that the user added. */
export function useOwnVarieties(cropId: string): CustomVariety[] | undefined {
  const rows = useRows('customVarieties');
  return useMemo(() => rows?.filter((row) => row.cropId === cropId), [rows, cropId]);
}

/** Whether anything on record needs a crop, or a variety of it, to stay in the library. */
export function useIsInUse(cropId: string, varietyId?: string): boolean {
  const plantings = useRows('plantings');
  const trees = useRows('trees');
  const packets = useRows('seedPackets');
  const uses = (row: { cropId?: string | undefined; varietyId?: string | undefined }) =>
    row.cropId === cropId && (!varietyId || row.varietyId === varietyId);
  // While they are being read, better to say that it is.
  return [plantings, trees, packets].some((rows) => (rows ? rows.some(uses) : true));
}
