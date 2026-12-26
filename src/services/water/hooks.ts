/**
 * How wet every bed is and how full every water butt, worked out once for the whole app, so that the
 * map, Today and the sheets always show the same answer. It follows the records, the weather and
 * the clock.
 */
import { buildCatalogue } from '@/data/crops';
import {
  db,
  type Layout,
  type RecordOf,
  type RecordTable,
  readLayout,
  shared,
  useLayout,
} from '@/db';
import type { BedInfluences } from '@/domain/influences';
import type { ClimateStats, ISODate, WateringEvent, WeatherDay } from '@/domain/types';
import {
  type AdvisedBedWater,
  type ButtAdvice,
  type ButtLevel,
  buildTimeline,
  buttAdvice,
  buttLevels,
  computePlotWater,
  lastButt,
  noWeather,
  plotInfluences,
  roofSheds,
  usualWeather,
} from '@/domain/water';
import { once } from '../once';
import { plotTimeAt, usePlotTime, useWeather, type WeatherState, weatherService } from '../weather';

export interface PlotWater {
  /**
   * `no-location`: the user has not said where the plot is. `no-weather`: there is nothing recent to
   * go on, for example because the phone has been offline from the start.
   */
  status: 'loading' | 'no-location' | 'no-weather' | 'ready';
  /** By bed id. Empty unless ready. */
  beds: ReadonlyMap<string, AdvisedBedWater>;
  /**
   * By structure id, for the water butts whose size is known. Empty only while loading: without any
   * weather, what was taken out of them still counts.
   */
  butts: ReadonlyMap<string, ButtLevel>;
  /** The butt that the last watering came from. `usualSource` says whether the next one does. */
  lastButt?: ButtLevel | undefined;
  /** What was poured on the beds today. */
  poured: readonly WateringEvent[];
}

/** Every bed's water, the reasons for it and what to do. */
export function usePlotWater(): PlotWater {
  const { status, days } = useWeather();
  const { date, hour } = usePlotTime();
  return plotWater(useLayout(), useRecords(), status, days, date, hour);
}

/** One bed's water. It is undefined until the status is `ready`. */
export function useBedWater(
  bedId: string,
): Pick<PlotWater, 'status'> & { water?: AdvisedBedWater } {
  const { status, beds } = usePlotWater();
  const water = beds.get(bedId);
  return water ? { status, water } : { status };
}

/**
 * Where a water butt would earn its keep, by the weather of the plot. Undefined while loading, and
 * while nothing `isWanted`, because it takes a while to work out.
 */
export function useButtAdvice(isWanted = true): ButtAdvice[] | undefined {
  const layout = useLayout();
  const { climate } = useWeather();
  if (layout === null) return NO_ADVICE;
  return isWanted && layout ? plotButtAdvice(layout, climate?.normals) : undefined;
}

const NO_ADVICE: ButtAdvice[] = [];

/** What trees, buildings and fences do to a bed. Undefined while loading, or when it has gone. */
export function useBedInfluences(bedId: string | undefined): BedInfluences | undefined {
  const layout = useLayout();
  return bedId && layout ? influencesOf(layout).get(bedId) : undefined;
}

/** What a roof sheds in an ordinary year at the plot, and in a storm. Undefined while loading. */
export function useRoofSheds(roofM2: number): Pick<ButtAdvice, 'yearL' | 'stormL'> | undefined {
  const { status, climate } = useWeather();
  if (status === 'loading') return undefined;
  return roofSheds(roofM2, usualWeather(climate?.normals));
}

/**
 * The same as `usePlotWater`, at this moment, for an action that has nothing to draw. It does not
 * wait for the weather: while that is loading, there are no beds, and the butts go by the records.
 *
 * For waterings that are already written down, `without` leaves them out, and `on` takes the day
 * they were for. That is what the beds asked for just before them.
 */
export async function readPlotWater({
  on,
  without = [],
}: {
  on?: ISODate;
  without?: readonly WateringEvent['id'][];
} = {}): Promise<PlotWater> {
  const [layout, all] = await Promise.all([readLayout(), readRecords()]);
  const waterings = all.waterings.filter((w) => !without.includes(w.id));
  const { status, days } = weatherService.store.getState();
  const now = plotTimeAt(Date.now(), layout?.plot.location?.timezone);
  const isPast = on !== undefined && on < now.date;
  const { date, hour } = isPast ? { date: on, hour: 23 } : now;
  const weather = status === 'loading' ? 'unavailable' : status;
  return workOut(layout, { ...all, waterings }, weather, days, date, hour);
}

/** The same for one bed. Undefined when there is no answer. */
export async function readBedWater(
  bedId: string,
  options?: Parameters<typeof readPlotWater>[0],
): Promise<AdvisedBedWater | undefined> {
  return (await readPlotWater(options)).beds.get(bedId);
}

/** What was poured on the beds on a day, as it is written down at this moment. */
export const readPoured = async (date: ISODate): Promise<WateringEvent[]> =>
  (await db.wateringEvents.where({ date }).toArray()).filter((e) => e.deletedAt === null);

const recordsUsed = [
  'structures',
  'plantings',
  'harvests',
  'observations',
  'wateringEvents',
  'soilChecks',
  'amendments',
  'rainReadings',
  'customCrops',
  'customVarieties',
] as const satisfies RecordTable[];

const readRecords = () =>
  db.transaction('r', recordsUsed, async () => {
    const all = <T extends (typeof recordsUsed)[number]>(table: T) =>
      db.table<RecordOf<T>, string>(table).toArray();
    const live = async <T extends (typeof recordsUsed)[number]>(table: T) =>
      (await all(table)).filter((r) => r.deletedAt === null);
    const catalogue = buildCatalogue(await live('customCrops'), await live('customVarieties'));
    return {
      plantings: await live('plantings'),
      harvests: await live('harvests'),
      observations: await live('observations'),
      waterings: await live('wateringEvents'),
      soilChecks: await live('soilChecks'),
      amendments: await live('amendments'),
      rainReadings: await live('rainReadings'),
      removed: (await all('structures')).filter((s) => s.deletedAt !== null),
      cropOf: catalogue.crop,
    };
  });

const useRecords = shared(recordsUsed, readRecords);

type Influences = ReturnType<typeof plotInfluences>;
const influences = new WeakMap<Layout, Influences>();

/** Trees, shade and shelter cost the most to work out, and only change with the layout. */
function influencesOf(layout: Layout): Influences {
  const { beds, ...around } = layout;
  const known = influences.get(layout) ?? plotInfluences(beds, around);
  influences.set(layout, known);
  return known;
}

function workOut(
  layout: Layout | null | undefined,
  records: Awaited<ReturnType<typeof readRecords>> | undefined,
  weather: WeatherState['status'],
  days: WeatherDay[],
  today: ISODate,
  hour: number,
): PlotWater {
  const none = { beds: new Map(), butts: new Map(), poured: [] };
  if (layout === undefined || records === undefined || weather === 'loading') {
    return { status: 'loading', ...none };
  }
  if (layout === null) return { status: 'no-location', ...none };
  const { plot, structures } = layout;
  const { waterings, rainReadings, removed } = records;
  const timeZone = plot.location?.timezone;
  const timeline = buildTimeline({ weather: days, rainReadings, today, hour, timeZone });
  const levels = buttLevels({
    structures,
    removed,
    waterings,
    timeline: timeline ?? noWeather(today, timeZone),
  });
  const known = {
    butts: levels,
    lastButt: lastButt(waterings, levels),
    poured: waterings.filter(({ date }) => date === today),
  };
  if (!timeline) {
    return { status: weather === 'no-location' ? weather : 'no-weather', ...none, ...known };
  }
  const beds = computePlotWater(timeline, {
    ...records,
    plot,
    beds: layout.beds,
    influences: influencesOf(layout),
  });
  return { status: 'ready', beds, ...known };
}

/** What the screens share. */
const plotWater = once(workOut);
const plotButtAdvice = once((layout: Layout, normals: ClimateStats['normals'] | undefined) =>
  buttAdvice(layout, { influences: influencesOf(layout), normals }),
);
