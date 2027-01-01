/** What the screens read, joined and kept up to date. */
import { useMemo } from 'react';
import { useToday } from '@/app/shell';
import type { Catalogue } from '@/data/crops';
import { useCatalogue, useLayout, useRows } from '@/db';
import { yearOf } from '@/domain/dates';
import { toldApart } from '@/domain/geometry';
import type { PacketBox } from '@/domain/seeds';
import { useHousehold } from '@/services/plan';
import { useFrostDates, useUsualWarmth } from '@/services/weather';
import type { Records } from './model/advice';
import { createJoin, type Growing, type Grown } from './model/grown';
import { type StandingTree, standingIn } from './model/trees';

/** What a planting is judged by. Undefined while loading, as with every hook here. */
export function useGrowing(): (Growing & { catalogue: Catalogue }) | undefined {
  const today = useToday();
  const catalogue = useCatalogue();
  const beds = useRows('beds');
  const harvests = useRows('harvests');
  const frost = useFrostDates(yearOf(today));
  const household = useHousehold();
  const warmth = useUsualWarmth();
  return useMemo(
    () =>
      catalogue &&
      beds &&
      harvests && { catalogue, beds, harvests, frost, today, household, warmth },
    [catalogue, beds, harvests, frost, today, household, warmth],
  );
}

/** One for the whole app, so that the map and the sheet do not both work everything out. */
const join = createJoin();

/** Every planting, with what is known about each. */
export function usePlantings(): Grown[] | undefined {
  const growing = useGrowing();
  const rows = useRows('plantings');
  return useMemo(() => growing && rows && join(rows, growing), [growing, rows]);
}

export function useBedPlantings(bedId: string): Grown[] | undefined {
  const all = usePlantings();
  return useMemo(() => all?.filter((g) => g.row.bedId === bedId), [all, bedId]);
}

/** What is in the seed box, to start something from. */
export function usePacketBox(): PacketBox | undefined {
  const growing = useGrowing();
  const packets = useRows('seedPackets');
  return useMemo(() => {
    if (!growing || !packets) return undefined;
    const { catalogue, frost, today } = growing;
    return { packets, crops: catalogue.crop, frost, today };
  }, [growing, packets]);
}

/** The trees that stand in a bed. */
export function useStandingTrees(bedId: string): StandingTree[] | undefined {
  const today = useToday();
  const catalogue = useCatalogue();
  const layout = useLayout();
  const harvests = useRows('harvests');
  return useMemo(() => {
    if (!layout || !catalogue || !harvests) return undefined;
    const bed = layout.beds.find(({ id }) => id === bedId);
    const trees = toldApart(layout.trees, layout.plot.northBearingDeg);
    const orchard = { trees, harvests, cropOf: catalogue.crop, today };
    return bed ? standingIn(bed, orchard) : [];
  }, [bedId, layout, catalogue, harvests, today]);
}

/** How many plantings in a bed are of a crop that the library does not have, so nothing is known. */
export function useUnknownCrops(bedId: string): number {
  const catalogue = useCatalogue();
  const rows = useRows('plantings');
  const isUnknown = (cropId: string) => catalogue !== undefined && !catalogue.crop(cropId);
  return rows?.filter((p) => p.bedId === bedId && isUnknown(p.cropId)).length ?? 0;
}

/** What the advice about a bed goes by. */
export function useRecords(): Records | undefined {
  const growing = useGrowing();
  const plantings = useRows('plantings');
  const amendments = useRows('amendments');
  const problemLogs = useRows('problemLogs');
  const around = useLayout();
  return useMemo(() => {
    if (!growing || !plantings || !amendments || !problemLogs || !around) return undefined;
    const { catalogue, ...known } = growing;
    return { ...known, plantings, amendments, problemLogs, crops: catalogue.crop, around };
  }, [growing, plantings, amendments, problemLogs, around]);
}
