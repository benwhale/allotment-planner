/** Small builders shared by the water tests. */
import { addDays } from '../../dates';
import type {
  Amendment,
  Bed,
  Crop,
  ISODate,
  New,
  Planting,
  SoilCheck,
  WateringEvent,
  WeatherDay,
} from '../../types';
import { buildTimeline, type Timeline } from '../timeline';
import summer from './summer.json';

let serial = 0;
/** Ids count up and times go up by an hour, so that records keep the order they were made in. */
export function meta() {
  serial += 1;
  const id = `row-${String(serial).padStart(5, '0')}`;
  const at = serial * 3_600_000;
  return { id, createdAt: at, updatedAt: at, deletedAt: null, rev: 1 };
}

export function makeBed(over: Partial<Bed> = {}): Bed {
  return {
    ...meta(),
    id: 'bed',
    plotId: 'plot',
    name: 'Bed',
    shape: { type: 'rect', x: 0, y: 0, w: 300, h: 120 },
    z: 0,
    use: 'annual',
    soil: 'loam',
    soilDepthCm: null,
    raised: false,
    cover: 'open',
    mulch: 'none',
    exposure: 'normal',
    slope: false,
    ...over,
  };
}

/** Figures from research 03 §2.5. The rest of each crop does not matter to water. */
const waters: Record<string, Crop['water'] & { lifecycle?: Crop['lifecycle'] }> = {
  parsnip: water([0.5, 1.05, 0.95], [30, 40, 70, 30], 50, 0.4),
  leek: water([0.7, 1, 1], [30, 45, 90, 30], 30, 0.3),
  'purple-sprouting-broccoli': water([0.7, 1.05, 0.95], [30, 35, 35, 10], 40, 0.45),
  lettuce: water([0.7, 1, 0.95], [20, 25, 20, 5], 30, 0.3),
  potato: water([0.5, 1.15, 0.75], [25, 30, 40, 25], 40, 0.35),
  tomato: water([0.6, 1.15, 0.8], [30, 40, 45, 30], 70, 0.4),
  strawberry: { ...water([0.4, 0.85, 0.75], [30, 40, 90, 45], 20, 0.2), lifecycle: 'perennial' },
  rhubarb: { ...water([0.4, 0.95, 0.75], [30, 40, 90, 45], 50, 0.4), lifecycle: 'perennial' },
};
/** Centimetres in the row and between the rows, for telling where a can is poured. */
const spacings: Record<string, [number, number]> = {
  parsnip: [15, 30],
  leek: [15, 30],
  'purple-sprouting-broccoli': [70, 70],
  lettuce: [25, 30],
  potato: [35, 70],
  tomato: [50, 75],
  strawberry: [38, 75],
  rhubarb: [100, 120],
};

function water(
  kc: Crop['water']['kc'],
  stageDays: Crop['water']['stageDays'],
  rootDepthCm: number,
  depletionP: number,
): Crop['water'] {
  return { need: 'medium', kc, stageDays, rootDepthCm, depletionP, criticalStages: [] };
}

const ways = (['direct-sow', 'indoor-sow', 'plants', 'sets', 'tubers', 'crowns'] as const).map(
  (method) => ({
    id: method,
    label: '',
    anchor: 'last-frost',
    sowWeeks: [-10, 10],
    frostShift: 'none',
  }),
);

export function cropOf(id: string): Crop | undefined {
  const found = waters[id];
  if (!found) return undefined;
  const { lifecycle = 'annual', ...rest } = found;
  const [inRowCm, betweenRowCm] = spacings[id] ?? [30, 30];
  // All it reads. It takes so long to ripen that none is ever taken to be long gone.
  const harvest = { style: 'pick-over', durationDays: 365 };
  const lists = { care: [], varieties: [], methods: ways, daysToMaturity: [365, 365] };
  const spacing = { inRowCm, betweenRowCm };
  return { id, name: id, lifecycle, water: rest, harvest, spacing, ...lists } as unknown as Crop;
}

export function makePlanting(over: Partial<New<Planting>> = {}): Planting {
  return {
    ...meta(),
    plotId: 'plot',
    bedId: 'bed',
    cropId: 'potato',
    methodId: 'tubers',
    layout: 'rows',
    seasonYear: 2026,
    plan: {},
    actual: {},
    seed: 1,
    ...over,
  };
}

export function pouring(date: ISODate, litres: number, over: Partial<WateringEvent> = {}) {
  const event: WateringEvent = {
    ...meta(),
    bedId: 'bed',
    date,
    kind: 'litres',
    litres,
    method: 'can',
    ...over,
  };
  return event;
}

export function felt(date: ISODate, state: SoilCheck['state'], bedId = 'bed'): SoilCheck {
  return { ...meta(), bedId, date, state };
}

export function amend(
  date: ISODate,
  kind: Amendment['kind'],
  over: Partial<Amendment> = {},
): Amendment {
  return { ...meta(), bedId: 'bed', date, kind, ...over };
}

/**
 * Weather that is the same every day from one date to another, with some days changed. Days after
 * `today` are forecast.
 */
export function steady(input: {
  from: ISODate;
  to: ISODate;
  today?: ISODate;
  et0Mm?: number;
  rain?: Record<ISODate, number>;
  prob?: Record<ISODate, number>;
}): WeatherDay[] {
  const { from, to, today = to, et0Mm = 4, rain = {}, prob = {} } = input;
  const days: WeatherDay[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const probability = prob[date];
    days.push({
      key: `here:${date}`,
      date,
      kind: date <= today ? 'observed' : 'forecast',
      rainMm: rain[date] ?? 0,
      et0Mm,
      tMinC: 10,
      tMaxC: 20,
      ...(probability === undefined ? {} : { rainProb: probability }),
      fetchedAt: 0,
    });
  }
  return days;
}

export function timelineOf(input: Parameters<typeof buildTimeline>[0]): Timeline {
  const timeline = buildTimeline(input);
  if (!timeline) throw new Error('No weather');
  return timeline;
}

/** Epoch ms of a whole hour, for plots that keep UTC. */
export const at = (date: ISODate, hour: number) =>
  Date.parse(`${date}T00:00:00Z`) + hour * 3_600_000;

/** One value for each hour of a day, from the few that are not zero. */
export const byHour = (mm: Record<number, number>) =>
  Array.from({ length: 24 }, (_, hour) => mm[hour] ?? 0);

/** Makes one day of a run the forecast that the app holds on the day itself, hour by hour. */
export function hourly(
  weather: WeatherDay[],
  date: ISODate,
  mm: Record<number, number>,
  { probPct = 90, fetchedAt = at(date, 6) } = {},
): WeatherDay[] {
  const rainByHourMm = byHour(mm);
  const rainMm = rainByHourMm.reduce((a, b) => a + b, 0);
  return weather.map((d) =>
    d.date === date
      ? { ...d, kind: 'forecast', rainMm, rainProb: probPct, rainByHourMm, fetchedAt }
      : d,
  );
}

/** The recorded season as it looked on a day: observed up to then, a perfect forecast after. */
export function recordedSummer(today: ISODate): WeatherDay[] {
  return (summer.days as [string, number, number, number, number][])
    .filter(([date]) => date <= addDays(today, 15))
    .map(([date, rainMm, et0Mm, tMinC, tMaxC]) => ({
      key: `summer:${date}`,
      date,
      kind: date <= today ? 'observed' : 'forecast',
      rainMm,
      et0Mm,
      tMinC,
      tMaxC,
      fetchedAt: 0,
    }));
}
