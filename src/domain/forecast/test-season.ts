/** A made-up place and its weather, and plantings of the real crops, for the tests of this folder. */
import { builtInCatalogue } from '../../data/crops';
import { addDays, daysBetween } from '../dates';
import { nextPlan } from '../schedule';
import { methodOf } from '../schedule/crop';
import { aDay, frost } from '../schedule/test-crops';
import { aBed, aRow } from '../tasks/test-plot';
import type {
  ClimateStats,
  Crop,
  CropMethod,
  Harvest,
  ISODate,
  Observation,
  Planting,
  WeatherDay,
} from '../types';
import { usualTemperature } from '../weather';
import { type ForecastOutlook, type ForecastRecords, plotForecasts } from './plot';

/** Ordinary lowland weather, made up. */
export const climate: ClimateStats = {
  key: '0,0',
  computedAt: 0,
  years: 30,
  lastFrostDoy: [100, 110, 120, 130],
  firstFrostDoy: [275, 285, 295, 305],
  lastGrassFrostDoy: [110, 120, 130, 140],
  normals: {
    tMinC: [2, 2, 3, 5, 8, 11, 13, 13, 11, 8, 5, 2],
    tMaxC: [8, 8, 11, 13, 17, 19, 21, 21, 18, 14, 10, 8],
    rainMm: Array(12).fill(70),
    et0Mm: Array(12).fill(40),
    coolC: Array(12).fill(-0.8),
    warmC: Array(12).fill(0.8),
  },
};

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };

export const cropNamed = (id: string): Crop => {
  const crop = builtInCatalogue.crop(id);
  if (!crop) throw new Error(`No ${id}`);
  return crop;
};

/** Measured days that are so much warmer (+) or cooler than usual, up to and including `to`. */
export function weatherOf(from: ISODate, to: ISODate, byC = 0): WeatherDay[] {
  return Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => {
    const date = addDays(from, i);
    const { tMinC, tMaxC } = usualTemperature(climate, date) as { tMinC: number; tMaxC: number };
    return aDay(date, { tMinC: tMinC + byC, tMaxC: tMaxC + byC });
  });
}

/** A planting whose first stage was done on a day, planned for that day. */
export function grown(
  cropId: string,
  methodId: CropMethod['id'],
  start: ISODate,
  over: Partial<Planting> = {},
): Planting {
  const crop = cropNamed(cropId);
  const method = methodOf(crop, methodId);
  const plan = nextPlan({ crop, method }, frost, start, { slotDays: 0 });
  const [first] = (['sowIndoors', 'sowDirect', 'plantOut'] as const).filter((s) => plan[s]);
  return aRow({
    id: cropId,
    plotId: 'plot',
    bedId: '1',
    cropId,
    methodId,
    layout: 'rows',
    seasonYear: Number(start.slice(0, 4)),
    plan: { ...plan, ...(first && { [first]: { from: start, to: start } }) },
    actual: first ? { [first]: start } : {},
    seed: 1,
    ...over,
  });
}

export const saw = (
  owner: string | { treeId: string },
  date: ISODate,
  what: Partial<Observation>,
): Observation => ({
  ...meta,
  id: `${JSON.stringify(owner)} ${date} ${JSON.stringify(what)}`,
  ...(typeof owner === 'string' ? { plantingId: owner } : owner),
  date,
  ...what,
});

export const picked = (
  plantingId: string,
  date: ISODate,
  over: Partial<Harvest> = {},
): Harvest => ({
  ...meta,
  id: `${plantingId} ${date}`,
  plantingId,
  date,
  quantity: { kind: 'rough', size: 'bowl' },
  ...over,
});

export const recordsOf = (over: Partial<ForecastRecords>): ForecastRecords => ({
  beds: [aBed('1'), aBed('2')],
  plantings: [],
  trees: [],
  harvests: [],
  observations: [],
  problemLogs: [],
  ...over,
});

export const outlookOn = (
  today: ISODate,
  over: Partial<ForecastOutlook> = {},
): ForecastOutlook => ({ library: builtInCatalogue, frost, today, climate, weather: [], ...over });

/** The forecast of one planting, with what was seen and picked of it. */
export function foresee(
  planting: Planting,
  today: ISODate,
  over: Partial<ForecastRecords> & { outlook?: Partial<ForecastOutlook> } = {},
) {
  const { outlook, ...records } = over;
  const all = plotForecasts(
    recordsOf({ plantings: [planting], ...records }),
    outlookOn(today, outlook),
  );
  const one = all.plantings.find((p) => p.planting.id === planting.id);
  if (!one?.forecast) throw new Error('Nothing to forecast');
  return one.forecast;
}
