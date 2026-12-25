/** How many hours of direct sun a bed gets on a clear day, and what keeps the rest off it. */
import { pointsEvery } from '../geometry';
import type { Bed, Crop, ISODate } from '../types';
import type { Surroundings } from '.';
import {
  DEFAULT_LATITUDE,
  isBehind,
  near,
  type Obstacle,
  obstacles,
  sunPosition,
  towards,
} from './sun';

/**
 * Lower sun is not counted, because something beyond the plot is nearly always in its way: a house, a
 * row of trees, a hill. How high that reaches is our assumption.
 */
const LOW_SUN_DEG = 10;
const STEP_HOURS = 0.5;
/** So close that a row of trees can't stand on all of the points, or between them all. */
const POINTS_CM = 60;
/** What keeps off less than this is not worth a mention. */
export const NOTABLE_HOURS = 0.5;
/** The share of its shade that must fall in one part of the day to say that it is then. */
const MOSTLY = 2 / 3;

/** By the sun: its midday is about 1 in the afternoon in summer. */
export type PartOfDay = 'morning' | 'midday' | 'afternoon' | 'day';

export interface Shade {
  kind: Obstacle['kind'];
  id: string;
  name: string;
  /** Hours of sun that it keeps off the bed by itself. */
  hours: number;
  /** When it does most of that. */
  when: PartOfDay;
}

export interface BedSun {
  /** Hours of direct sun, averaged over the bed. */
  hours: number;
  /** What it would get with nothing round it. */
  openHours: number;
  /** The most first. */
  shades: Shade[];
}

/** On a clear day in the middle of a month, from 1 to 12. */
export function sunOnBed(
  { shape }: Pick<Bed, 'shape'>,
  around: Surroundings,
  month: number,
): BedSun {
  const { northBearingDeg, location } = around.plot;
  const date: ISODate = `2026-${String(month).padStart(2, '0')}-15`; // the same in any year
  const things = near(obstacles(around), shape)
    .map((thing) => ({
      thing,
      taken: thing.sunTaken(date),
      kept: { morning: 0, midday: 0, afternoon: 0 },
    }))
    .filter(({ taken }) => taken > 0);
  const points = pointsEvery(shape, POINTS_CM);
  /** From the sum over all points and steps to hours on the whole bed. */
  const inHours = (sum: number) => (sum * STEP_HOURS) / Math.max(1, points.length);
  let lit = 0;
  let openHours = 0;
  for (let hour = STEP_HOURS / 2; hour < 24; hour += STEP_HOURS) {
    const sun = sunPosition(location?.lat ?? DEFAULT_LATITUDE, date, hour);
    if (sun.altitudeDeg < LOW_SUN_DEG) continue;
    openHours += STEP_HOURS;
    const part = hour < 11 ? 'morning' : hour > 13 ? 'afternoon' : 'midday';
    const dir = towards(sun.azimuthDeg, northBearingDeg);
    for (const p of points) {
      let left = 1;
      for (const { thing, taken, kept } of things) {
        if (!isBehind(thing, p, sun, dir)) continue;
        kept[part] += taken;
        left *= 1 - taken;
      }
      lit += left;
    }
  }
  const shades = things
    .map(({ thing: { kind, id, name }, kept }): Shade => {
      const total = kept.morning + kept.midday + kept.afternoon;
      const most = (['morning', 'midday', 'afternoon'] as const).find(
        (part) => kept[part] >= total * MOSTLY,
      );
      return { kind, id, name, hours: inHours(total), when: most ?? 'day' };
    })
    .filter((shade) => shade.hours >= NOTABLE_HOURS)
    .sort((a, b) => b.hours - a.hours);
  return { hours: inHours(lit), openHours, shades };
}

/** From January to December. */
export const sunThroughYear = (bed: Pick<Bed, 'shape'>, around: Surroundings): BedSun[] =>
  Array.from({ length: 12 }, (_, i) => sunOnBed(bed, around, i + 1));

export type SunLevel = 'full' | 'part' | 'shade';

/**
 * The hours of direct sun a day, at midsummer, from which it counts as full sun and as part shade
 * (https://www.rhs.org.uk/garden-design/shade-gardening).
 */
export const LEAST_SUN = { full: 6, part: 3 } as const;

/** At midsummer, for telling how well a place suits a crop. */
export const summerSunOn = (bed: Pick<Bed, 'shape'>, around: Surroundings): number =>
  sunOnBed(bed, around, 6).hours;

/** What is too little about it for a crop. Null when it has enough. */
export function lackOfSun(need: Crop['sun'], hours: number): 'Little sun' | 'Part shade' | null {
  const level = sunLevel(hours);
  if (level === 'shade') return 'Little sun';
  return need === 'full' && level === 'part' ? 'Part shade' : null;
}

/** What gardeners call it. */
export function sunLevel(hours: number): SunLevel {
  const shown = Math.round(hours);
  return shown >= LEAST_SUN.full ? 'full' : shown >= LEAST_SUN.part ? 'part' : 'shade';
}
