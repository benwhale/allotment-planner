/**
 * When everything on the plot will be ready, worked out once for the whole app, so that the map,
 * Today, the sheets and the pages of plantings always give the same dates.
 */
import { buildCatalogue, type Catalogue } from '@/data/crops';
import { db, type Layout, type RecordOf, type RecordTable, shared, useLayout } from '@/db';
import { yearOf } from '@/domain/dates';
import {
  type Acceptance,
  acceptance,
  observationPrompts,
  type PlotForecasts,
  planAdjustments,
  plotForecasts,
} from '@/domain/forecast';
import type { PlotFrost } from '@/domain/frost';
import { type Drafted, storedDraft } from '@/domain/suggest';
import type {
  ClimateStats,
  FrostDates,
  HarvestForecast,
  ISODate,
  PlanAdjustment,
  Task,
  WeatherDay,
} from '@/domain/types';
import type { Warmth } from '@/domain/weather';
import { once } from '../once';
import { useFrostDates, usePlotFrost, usePlotTime, useUsualWarmth, useWeather } from '../weather';

/** Undefined while loading. Without any weather the dates go by the calendar and by what was seen. */
export function useForecasts(): PlotForecasts | undefined {
  const { date } = usePlotTime();
  const { days, climate } = useWeather();
  const frost = useFrost(date);
  return forecasts(useLayout(), useRecords(), days, climate, frost, usePlotFrost(), date);
}

/** What is expected of one planting or tree. Undefined while loading, and when nothing is. */
export const useForecast = (id: string): HarvestForecast | undefined => useForecasts()?.of.get(id);

/** What to ask about today, most useful first. Undefined while loading. */
export function useObservationPrompts(): Task[] | undefined {
  const { date } = usePlotTime();
  return prompts(useForecasts(), useRecords(), date);
}

/** Changes to the plan to propose, each followed by the other ways out. Undefined while loading. */
export function usePlanAdjustments(): PlanAdjustment[] | undefined {
  const { date } = usePlotTime();
  const [frost, warmth] = [useFrost(date), useUsualWarmth()];
  return adjustments(useForecasts(), useLayout(), useRecords(), frost, date, warmth);
}

/** Works out what a change to the plan would store. Undefined while loading. */
export function useAcceptance(): ((adjustment: PlanAdjustment) => Acceptance) | undefined {
  const { date: today } = usePlotTime();
  const known = useForecasts();
  const records = useRecords();
  const beds = useLayout()?.beds;
  const frost = useFrost(today);
  if (!known || !records || !beds) return undefined;
  const { crop, variety } = records.library;
  return (adjustment) =>
    acceptance(adjustment, {
      all: known.plantings,
      frost,
      today,
      records: { beds, crop, variety },
    });
}

const recordsUsed = [
  'plantings',
  'harvests',
  'observations',
  'problemLogs',
  'amendments',
  'taskStates',
  'seedPackets',
  'growItems',
  'customCrops',
  'customVarieties',
] as const satisfies RecordTable[];

const readRecords = () =>
  db.transaction('r', recordsUsed, async () => {
    const live = async <T extends (typeof recordsUsed)[number]>(table: T) =>
      (await db.table<RecordOf<T>, string>(table).toArray()).filter((r) => r.deletedAt === null);
    const library: Catalogue = buildCatalogue(
      await live('customCrops'),
      await live('customVarieties'),
    );
    return {
      library,
      plantings: await live('plantings'),
      harvests: await live('harvests'),
      observations: await live('observations'),
      problemLogs: await live('problemLogs'),
      amendments: await live('amendments'),
      taskStates: await live('taskStates'),
      seedPackets: await live('seedPackets'),
      growItems: await live('growItems'),
    };
  });

type Records = Awaited<ReturnType<typeof readRecords>>;
const useRecords = shared(recordsUsed, readRecords);

/** The same object for as long as the dates in it are the same, or nothing would be remembered. */
function useFrost(today: ISODate): FrostDates {
  const now = useFrostDates(yearOf(today));
  return sameFrost(JSON.stringify(now));
}
const sameFrost = once((frost: string) => JSON.parse(frost) as FrostDates);

const forecasts = once(
  (
    layout: Layout | null | undefined,
    records: Records | undefined,
    weather: WeatherDay[],
    climate: ClimateStats | null | undefined,
    frost: FrostDates,
    frostSettings: PlotFrost | undefined,
    today: ISODate,
  ): PlotForecasts | undefined => {
    if (!layout || !records || !frostSettings) return undefined;
    const { beds, trees } = layout;
    const { library } = records;
    const outlook = { library, today, frost, frostSettings, weather, climate };
    return plotForecasts({ ...records, beds, trees }, outlook);
  },
);

const prompts = once(
  (all: PlotForecasts | undefined, records: Records | undefined, today: ISODate) =>
    all && records && observationPrompts(all, records.taskStates, today),
);

const adjustments = once(
  (
    all: PlotForecasts | undefined,
    layout: Layout | null | undefined,
    records: Records | undefined,
    frost: FrostDates,
    today: ISODate,
    warmth: Warmth | null,
  ) => {
    if (!all || !layout || !records) return undefined;
    const { library, growItems: items, taskStates } = records;
    const { crop, variety, crops } = library;
    const known = { ...layout, ...records, crop, variety };
    let drafted: Drafted | undefined;
    return planAdjustments(
      {
        records: known,
        crops,
        items,
        // Most days nothing is proposed, and then nobody asks for it.
        get drafted() {
          drafted ??= storedDraft({
            items,
            records: known,
            packets: known.seedPackets,
            frost,
            today,
            warmth,
          });
          return drafted;
        },
        all: all.plantings,
        frost,
        today,
      },
      taskStates,
    );
  },
);
