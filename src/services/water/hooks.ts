/**
 * How wet every bed is, worked out once for the whole app, so that the map, Today and the bed sheet
 * always show the same answer. It follows the records, the weather and the clock.
 */
import { buildCatalogue } from '@/data/crops';
import { db, type Layout, type RecordOf, type RecordTable, readLayout } from '@/db';
import type { ISODate, WateringEvent, WeatherDay } from '@/domain/types';
import { type AdvisedBedWater, computePlotWater, plotInfluences } from '@/domain/water';
import { plotTimeAt, usePlotTime, useWeather, type WeatherState, weatherService } from '../weather';
import { shared } from './live';

export interface PlotWater {
  /**
   * `no-location`: the user has not said where the plot is. `no-weather`: there is nothing recent to
   * go on, for example because the phone has been offline from the start.
   */
  status: 'loading' | 'no-location' | 'no-weather' | 'ready';
  /** By bed id. Empty unless ready. */
  beds: ReadonlyMap<string, AdvisedBedWater>;
}

/** Every bed's water, the reasons for it and what to do. */
export function usePlotWater(): PlotWater {
  const { status, days } = useWeather();
  const { date, hour } = usePlotTime();
  return plotWater(useLayoutRows(), useRecords(), status, days, date, hour);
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
 * Every bed's water at this moment, for an action that has nothing to draw. Empty where the hooks
 * would have no answer either, such as while no screen has asked for the weather yet.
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
} = {}): Promise<PlotWater['beds']> {
  const [layout, all] = await Promise.all([readLayout(), readRecords()]);
  const waterings = all.waterings.filter((w) => !without.includes(w.id));
  const { status, days } = weatherService.store.getState();
  const now = plotTimeAt(Date.now(), layout?.plot.location?.timezone);
  const isPast = on !== undefined && on < now.date;
  const { date, hour } = isPast ? { date: on, hour: 23 } : now;
  return workOut(layout, { ...all, waterings }, status, days, date, hour).beds;
}

/** The same for one bed. Undefined when there is no answer. */
export async function readBedWater(
  bedId: string,
  options?: Parameters<typeof readPlotWater>[0],
): Promise<AdvisedBedWater | undefined> {
  return (await readPlotWater(options)).get(bedId);
}

const useLayoutRows = shared(readLayout);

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

const useRecords = shared(readRecords);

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
  const none = (status: PlotWater['status']): PlotWater => ({ status, beds: new Map() });
  if (layout === undefined || records === undefined || weather === 'loading') {
    return none('loading');
  }
  if (layout === null || weather === 'no-location') return none('no-location');
  const beds = computePlotWater({
    ...records,
    plot: layout.plot,
    beds: layout.beds,
    influences: influencesOf(layout),
    weather: days,
    today,
    hour,
  });
  return beds ? { status: 'ready', beds } : none('no-weather');
}

/** What the screens share. */
const plotWater = once(workOut);
