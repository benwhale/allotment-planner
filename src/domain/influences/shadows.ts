/** Where the shadows fall on level ground, to draw them. How much sun a bed gets is in sun-hours.ts. */
import { clockAt } from '../clock';
import { DEFAULT_TIME_ZONE, dayOfYear } from '../dates';
import { outline, samplePoints, type Vec } from '../geometry';
import type { Bed, ISODate, Plot } from '../types';
import type { Surroundings } from '.';
import {
  DEFAULT_LATITUDE,
  isBehind,
  type Obstacle,
  obstacles,
  type SunPosition,
  sunPosition,
  towards,
} from './sun';
import { sunTaken } from './sun-hours';

/** The middle of England, as the latitude is. */
const DEFAULT_LONGITUDE = -1.5;
const RAD = Math.PI / 180;

export interface Shadow {
  kind: Obstacle['kind'];
  id: string;
  /** They overlap, and run the same way round, so that one path of them all is filled as one shape. */
  outlines: Vec[][];
  /** Some of the sun comes through: between bare branches. */
  isThin: boolean;
}

/**
 * The time by the sun, for `sunPosition`, when a clock at the plot shows `clockHour`. The sun is
 * behind the clock in summer time and in the west of a time zone, and up to 16 minutes either way with
 * the time of year (the equation of time).
 */
export function solarHour(
  clockHour: number,
  date: ISODate,
  location?: Pick<NonNullable<Plot['location']>, 'lon' | 'timezone'>,
): number {
  const { lon, timezone } = location ?? { lon: DEFAULT_LONGITUDE, timezone: DEFAULT_TIME_ZONE };
  const ahead = clockAt(Date.parse(`${date}T12:00:00Z`), timezone).hour - 12;
  const b = ((2 * Math.PI) / 365) * (dayOfYear(date) - 81);
  const equationMin = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  return (((clockHour - ahead + lon / 15 + equationMin / 60) % 24) + 24) % 24;
}

/** While the sun stands lower than this it lights nothing, and a shadow would have no end. */
const SUN_UP_DEG = 1;

/** Where the sun is at a time by the clock. Null while it is down. */
function sunAt({ location }: Surroundings['plot'], date: ISODate, clockHour: number) {
  const hour = solarHour(clockHour, date, location);
  const sun = sunPosition(location?.lat ?? DEFAULT_LATITUDE, date, hour);
  return sun.altitudeDeg < SUN_UP_DEG ? null : sun;
}

/** What takes direct sun away, and how much of it. */
const inTheWay = (around: Surroundings, date: ISODate) =>
  obstacles(around)
    .map((thing) => ({ thing, taken: sunTaken(thing.opacity(date)) }))
    .filter(({ taken }) => taken > 0);

/** The shadow of all that keeps the sun off, at a time by the clock. Null while the sun is down. */
export function shadowsAt(around: Surroundings, date: ISODate, clockHour: number): Shadow[] | null {
  const sun = sunAt(around.plot, date, clockHour);
  if (!sun) return null;
  const fall = fallOf(sun, around.plot.northBearingDeg);
  return inTheWay(around, date).map(({ thing, taken }) => ({
    kind: thing.kind,
    id: thing.id,
    outlines: swept(thing, fall),
    isThin: taken < 1,
  }));
}

const LIT_CELLS = 8;

/** The share of a bed that is in the sun at a time by the clock, 0 to 1. */
export function sunlitShare(
  { shape }: Pick<Bed, 'shape'>,
  around: Surroundings,
  date: ISODate,
  clockHour: number,
): number {
  const sun = sunAt(around.plot, date, clockHour);
  if (!sun) return 0;
  const dir = towards(sun.azimuthDeg, around.plot.northBearingDeg);
  const things = inTheWay(around, date);
  const points = samplePoints(shape, LIT_CELLS);
  const lit = points.map((p) =>
    things.reduce(
      (left, { thing, taken }) => (isBehind(thing, p, sun, dir) ? left * (1 - taken) : left),
      1,
    ),
  );
  return lit.reduce((sum, left) => sum + left, 0) / Math.max(1, points.length);
}

/** How far a shadow falls for each centimetre of height, and which way on the map. */
function fallOf(sun: SunPosition, northBearingDeg: number): Vec {
  const dir = towards(sun.azimuthDeg + 180, northBearingDeg);
  const perCm = 1 / Math.tan(sun.altitudeDeg * RAD);
  return { x: dir.x * perCm, y: dir.y * perCm };
}

/** All that a shape covers on its way from where its foot throws its shadow to where its top does. */
function swept({ shape, baseCm, topCm }: Obstacle, fall: Vec): Vec[][] {
  const corners = outline(shape);
  const at = (heightCm: number) =>
    corners.map(({ x, y }) => ({ x: x + fall.x * heightCm, y: y + fall.y * heightCm }));
  const [near, far] = [at(baseCm), at(topCm)];
  const sides = near.map((a, i) => {
    const j = (i + 1) % near.length;
    return [a, near[j], far[j], far[i]] as Vec[];
  });
  return [near, far, ...sides].map(clockwise);
}

function clockwise(ring: Vec[]): Vec[] {
  const area = ring.reduce((sum, a, i) => {
    const b = ring[(i + 1) % ring.length] as Vec;
    return sum + a.x * b.y - b.x * a.y;
  }, 0);
  return area < 0 ? [...ring].reverse() : ring;
}
