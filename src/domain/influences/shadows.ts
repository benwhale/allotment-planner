/** Where the shadows fall on level ground, to draw them. How much sun a bed gets is in sun-hours.ts. */
import { clockAt } from '../clock';
import { DEFAULT_TIME_ZONE, dayOfYear } from '../dates';
import { outline, type Vec } from '../geometry';
import type { ISODate, Plot } from '../types';
import type { Surroundings } from '.';
import { DEFAULT_LATITUDE, type Obstacle, obstacles, sunPosition, towards } from './sun';

/** The middle of England, as the latitude is. */
const DEFAULT_LONGITUDE = -1.5;
const RAD = Math.PI / 180;

export interface Shadow {
  kind: Obstacle['kind'];
  id: string;
  /** They overlap, and run the same way round, so that one path of them all is filled as one shape. */
  outlines: Vec[][];
  /** Share of the sun that is stopped, 0 to 1. */
  opacity: number;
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

/** The shadow of everything that stands up, at a time by the clock. Null while the sun is down. */
export function shadowsAt(
  { plot, ...things }: Surroundings,
  date: ISODate,
  clockHour: number,
): Shadow[] | null {
  const { location, northBearingDeg } = plot;
  const hour = solarHour(clockHour, date, location);
  const sun = sunPosition(location?.lat ?? DEFAULT_LATITUDE, date, hour);
  if (sun.altitudeDeg < SUN_UP_DEG) return null;
  const dir = towards(sun.azimuthDeg + 180, northBearingDeg);
  const perCm = 1 / Math.tan(sun.altitudeDeg * RAD);
  const fall = { x: dir.x * perCm, y: dir.y * perCm };
  return obstacles(things).map((thing) => ({
    kind: thing.kind,
    id: thing.id,
    outlines: swept(thing, fall),
    opacity: thing.opacity(date),
  }));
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
