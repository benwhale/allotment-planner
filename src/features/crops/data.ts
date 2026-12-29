/** What the crop screens read, kept up to date. Undefined while loading. */
import { useMemo } from 'react';
import { useToday } from '@/app/shell';
import type { Catalogue } from '@/data/crops';
import { useCatalogue, useLayout, useRows } from '@/db';
import { yearOf } from '@/domain/dates';
import { toldApart } from '@/domain/geometry';
import { type CropResult, resultsUntil } from '@/domain/results';
import { seasonAfter } from '@/domain/rotation';
import { type Packet, packetsIn } from '@/domain/seeds';
import type { CustomCrop, CustomVariety, FrostDates, ISODate } from '@/domain/types';
import { usePlanRows } from '@/services/plan';
import { useFrostDates } from '@/services/weather';
import { type InPlan, planLookup } from './model/in-plan';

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

/** The packets in the seed box, by crop, and how good each of them still is. */
export function usePackets({ catalogue, frost, today }: Library): Packet[] | undefined {
  const packets = useRows('seedPackets');
  return useMemo(
    () => packets && packetsIn({ packets, crops: catalogue.crop, frost, today }),
    [packets, catalogue, frost, today],
  );
}

/** How each crop did the last time it was grown, by its id. */
export function useResults({
  catalogue: { crop, variety },
  today,
}: Library): ReadonlyMap<string, CropResult> | undefined {
  const plantings = useRows('plantings');
  const harvests = useRows('harvests');
  const problemLogs = useRows('problemLogs');
  return useMemo(
    () =>
      plantings && harvests && problemLogs
        ? resultsUntil(seasonAfter(today), { plantings, harvests, problemLogs, crop, variety })
        : undefined,
    [plantings, harvests, problemLogs, crop, variety, today],
  );
}

/** What the plan has of any crop, for a season and those after it. */
export function usePlanLookup(
  catalogue: Catalogue,
  today: ISODate,
): ((cropId: string, season: number) => InPlan) | undefined {
  const rows = usePlanRows();
  const layout = useLayout();
  return useMemo(() => {
    if (!rows || !layout) return undefined;
    const { beds, plot } = layout;
    const trees = toldApart(layout.trees, plot.northBearingDeg);
    return planLookup({ ...rows, beds, trees }, catalogue.crop, today);
  }, [rows, layout, catalogue, today]);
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
  const wanted = useRows('growItems');
  const uses = (row: { cropId?: string | undefined; varietyId?: string | undefined }) =>
    row.cropId === cropId && (!varietyId || row.varietyId === varietyId);
  // While they are being read, better to say that it is.
  return [plantings, trees, packets, wanted].some((rows) => (rows ? rows.some(uses) : true));
}
