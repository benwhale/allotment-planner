/**
 * Where the sun is and what stands in its way. A simple estimate from height, distance and bearing:
 * flat ground, clear sky, solar time.
 */
import { areaShade, CROWN_BASE_SHARE, foliage, structureShade } from '../../data/tables/shade';
import { hedgeDefaults, treeDefaults } from '../../data/tables/trees';
import { dayOfYear } from '../dates';
import { bounds, type Vec } from '../geometry';
import type { Area, ISODate, Plot, Shape, Structure, Tree } from '../types';
import { type Outlined, outlined, stretchesOver } from './ray';
import { leafFactor } from './roots';

/** The middle of England, for a plot with no location yet. */
export const DEFAULT_LATITUDE = 53;

const RAD = Math.PI / 180;

export interface SunPosition {
  /** Degrees above the horizon; negative at night. */
  altitudeDeg: number;
  /** Degrees clockwise from north. */
  azimuthDeg: number;
}

/** `solarHour` is 12 when the sun is due south, which in the UK is about noon GMT. */
export function sunPosition(latDeg: number, date: ISODate, solarHour: number): SunPosition {
  const lat = latDeg * RAD;
  const declination = -23.44 * RAD * Math.cos(((2 * Math.PI) / 365) * (dayOfYear(date) + 10));
  const hour = (solarHour - 12) * 15 * RAD;
  const sinAlt =
    Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hour);
  const east = -Math.cos(declination) * Math.sin(hour);
  const north =
    Math.cos(lat) * Math.sin(declination) - Math.sin(lat) * Math.cos(declination) * Math.cos(hour);
  return {
    altitudeDeg: Math.asin(sinAlt) / RAD,
    azimuthDeg: (Math.atan2(east, north) / RAD + 360) % 360,
  };
}

/**
 * A unit step on the map towards a compass bearing. `northBearingDeg` is how far north is turned
 * clockwise from straight up.
 */
export function towards(bearingDeg: number, northBearingDeg: number): Vec {
  const a = (bearingDeg + northBearingDeg) * RAD;
  return { x: Math.sin(a), y: -Math.cos(a) };
}

export interface Obstacle extends Outlined {
  kind: 'tree' | 'area' | 'structure';
  id: string;
  name: string;
  topCm: number;
  /** Sun can pass below this, as it does under a tree's crown. */
  baseCm: number;
  /** Share of direct sun stopped on a date. */
  opacity: (date: ISODate) => number;
}

export function obstacles(place: {
  trees: Tree[];
  areas: Area[];
  structures: Structure[];
}): Obstacle[] {
  const leafy = (evergreen: boolean, leafSeason: readonly [string, string]) => (date: ISODate) =>
    foliage.bare + (foliage.inLeaf - foliage.bare) * leafFactor({ evergreen, leafSeason }, date);

  const found: Omit<Obstacle, 'corners'>[] = [];
  for (const t of place.trees) {
    found.push({
      kind: 'tree',
      id: t.id,
      name: t.name,
      shape: { type: 'circle', cx: t.x, cy: t.y, r: t.canopyRadiusCm },
      topCm: t.heightCm,
      baseCm: t.heightCm * CROWN_BASE_SHARE,
      opacity: leafy(t.evergreen, treeDefaults(t).leafSeason),
    });
  }
  for (const a of place.areas) {
    const d = areaShade[a.kind];
    if (!d) continue;
    const inLeaf =
      a.kind === 'hedge' ? leafy(a.evergreen ?? false, hedgeDefaults(a).leafSeason) : null;
    found.push({
      kind: 'area',
      id: a.id,
      name: a.name ?? (a.kind === 'hedge' ? 'Hedge' : 'Fence'),
      shape: a.shape,
      topCm: a.heightCm ?? d.heightCm,
      baseCm: 0,
      // A hedge is denser than a tree: scale its foliage up to its own opacity.
      opacity: (date) => (inLeaf ? (d.opacity * inLeaf(date)) / foliage.inLeaf : d.opacity),
    });
  }
  for (const s of place.structures) {
    const d = structureShade[s.kind];
    found.push({
      kind: 'structure',
      id: s.id,
      name: s.name,
      shape: s.shape,
      topCm: s.heightCm ?? d.heightCm,
      baseCm: 0,
      opacity: () => d.opacity,
    });
  }
  return found.filter((o) => o.topCm > 0).map((o) => ({ ...o, ...outlined(o.shape) }));
}

/** Share of direct sun that gets past one thing to a point on the ground, 0 to 1. */
export function lightPast(o: Obstacle, p: Vec, sun: SunPosition, dir: Vec, date: ISODate): number {
  const rise = Math.tan(sun.altitudeDeg * RAD);
  const blocked = stretchesOver(o, p, dir).some(
    ([near, far]) => near * rise < o.topCm && far * rise > o.baseCm,
  );
  return blocked ? 1 - o.opacity(date) : 1;
}

/** Share of direct sun that reaches a point on the ground, 0 to 1. */
export function sunReaching(p: Vec, sun: SunPosition, dir: Vec, things: Obstacle[], date: ISODate) {
  if (sun.altitudeDeg <= 0) return 0;
  return things.reduce((light, o) => light * lightPast(o, p, sun, dir, date), 1);
}

export interface SunDay {
  /** Hours of sun the place gets on a clear day. */
  sunHours: number;
  /** Hours between sunrise and sunset. */
  daylightHours: number;
  /** Share of the day's direct sun energy lost to shade, 0 to 1. Low sun counts for little. */
  shadeFrac: number;
}

/** Average over some points on the ground. */
export function sunDay(
  points: Vec[],
  things: Obstacle[],
  plot: Pick<Plot, 'northBearingDeg' | 'location'>,
  date: ISODate,
  stepHours = 1,
): SunDay {
  const lat = plot.location?.lat ?? DEFAULT_LATITUDE;
  let sunHours = 0;
  let daylightHours = 0;
  let energy = 0;
  let open = 0;
  for (let h = stepHours / 2; h < 24; h += stepHours) {
    const sun = sunPosition(lat, date, h);
    if (sun.altitudeDeg <= 0) continue;
    const dir = towards(sun.azimuthDeg, plot.northBearingDeg);
    const strength = Math.sin(sun.altitudeDeg * RAD);
    const light =
      points.reduce((sum, p) => sum + sunReaching(p, sun, dir, things, date), 0) /
      Math.max(1, points.length);
    daylightHours += stepHours;
    sunHours += light * stepHours;
    energy += light * strength;
    open += strength;
  }
  return { sunHours, daylightHours, shadeFrac: open === 0 ? 0 : 1 - energy / open };
}

/** The furthest anything on the plot can throw a shadow worth counting. */
export function near(things: Obstacle[], target: Shape): Obstacle[] {
  const b = bounds(target);
  return things.filter((o) => {
    const reach = o.topCm * 6; // the sun is under 10° beyond this
    const c = bounds(o.shape);
    return (
      c.x - reach < b.x + b.w &&
      c.x + c.w + reach > b.x &&
      c.y - reach < b.y + b.h &&
      c.y + c.h + reach > b.y
    );
  });
}
