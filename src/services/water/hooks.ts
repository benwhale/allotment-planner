/**
 * How wet every bed is and how full every water butt, worked out once for the whole app, so that the
 * map, Today and the sheets always show the same answer. It follows the records, the weather and
 * the clock.
 */
import { useMemo } from 'react';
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
import type { ISODate, WateringEvent, WeatherDay } from '@/domain/types';
import {
  type AdvisedBedWater,
  type ButtAdvice,
  type ButtLevel,
  buildTimeline,
  buttAdvice,
  buttLevels,
  computePlotWater,
  noWeather,
  plotInfluences,
  roofSheds,
  usualButt,
  usualWeather,
} from '@/domain/water';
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
  /** The butt that the next watering comes from unless the user says otherwise. */
  usualButtId?: string | undefined;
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

/** Where a water butt would earn its keep, by the weather of the plot. Undefined while loading. */
export function useButtAdvice(): ButtAdvice[] | undefined {
  const layout = useLayout();
  const { climate } = useWeather();
  return useMemo(
    () =>
      layout
        ? buttAdvice(layout, { influences: influencesOf(layout), normals: climate?.normals })
        : layout === null
          ? []
          : undefined,
    [layout, climate],
  );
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

const recordsUsed = [
  'plantings',
  'wateringEvents',
  'soilChecks',
  'amendments',
  'rainReadings',
  'customCrops',
  'customVarieties',
] as const satisfies RecordTable[];

const readRecords = () =>
  db.transaction('r', recordsUsed, async () => {
    const live = async <T extends (typeof recordsUsed)[number]>(table: T) =>
      (await db.table<RecordOf<T>, string>(table).toArray()).filter((r) => r.deletedAt === null);
    const catalogue = buildCatalogue(await live('customCrops'), await live('customVarieties'));
    return {
      plantings: await live('plantings'),
      waterings: await live('wateringEvents'),
      soilChecks: await live('soilChecks'),
      amendments: await live('amendments'),
      rainReadings: await live('rainReadings'),
      cropOf: catalogue.crop,
    };
  });

const useRecords = shared(recordsUsed, readRecords);

/** Remembers the last answer, which is enough when every component asks the same question. */
function once<A extends unknown[], R>(work: (...args: A) => R): (...args: A) => R {
  let last: { args: A; answer: R } | undefined;
  return (...args) => {
    if (!last?.args.every((arg, i) => Object.is(arg, args[i]))) {
      last = { args, answer: work(...args) };
    }
    return last.answer;
  };
}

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
  const none = { beds: new Map(), butts: new Map() };
  if (layout === undefined || records === undefined || weather === 'loading') {
    return { status: 'loading', ...none };
  }
  if (layout === null) return { status: 'no-location', ...none };
  const { plot, structures } = layout;
  const { waterings, rainReadings } = records;
  const timeZone = plot.location?.timezone;
  const timeline = buildTimeline({ weather: days, rainReadings, today, hour, timeZone });
  const levels = buttLevels({
    structures,
    waterings,
    timeline: timeline ?? noWeather(today, timeZone),
  });
  const butts = {
    butts: levels,
    usualButtId: usualButt(waterings, levels, plot.defaults.canLitres)?.structureId,
  };
  if (!timeline) {
    return { status: weather === 'no-location' ? weather : 'no-weather', ...none, ...butts };
  }
  const beds = computePlotWater(timeline, {
    ...records,
    plot,
    beds: layout.beds,
    influences: influencesOf(layout),
  });
  return { status: 'ready', beds, ...butts };
}

/** What the screens share. */
const plotWater = once(workOut);
