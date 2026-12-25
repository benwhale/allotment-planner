/**
 * Where the sun is and what stands in its way. A simple estimate from height, distance and bearing:
 * flat ground, clear sky, solar time.
 */
import { areaShade, crownBaseCm, foliage, structureShade } from '../../data/tables/shade';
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
  /** Share of the light that it stops on a date, for how fast the soil dries behind it. */
  opacity: (date: ISODate) => number;
  /** Share of the hours of direct sun that it takes on a date, for what people are told. */
  sunTaken: (date: ISODate) => number;
}

type Stops = Pick<Obstacle, 'opacity' | 'sunTaken'>;

/** Glass, film and nets take a little of the light, but the sun shines in. */
const CLEAR = 0.25;

/** What stands there all year in the same way. */
const solid = (opacity: number): Stops => ({
  opacity: () => opacity,
  sunTaken: () => (opacity <= CLEAR ? 0 : 1),
});

/**
 * What has leaves, from how much of the light they stop. Behind them the light is dappled at best, and
 * that is shade. Bare branches let some of the sun through, and it is in between while leaves come and
 * go.
 */
function leafy(opacity: number, evergreen: boolean, leafSeason: readonly [string, string]): Stops {
  const bare = (opacity * foliage.bare) / foliage.inLeaf;
  const withLeaves = (inLeaf: number) => (date: ISODate) =>
    bare + (inLeaf - bare) * leafFactor({ evergreen, leafSeason }, date);
  return { opacity: withLeaves(opacity), sunTaken: withLeaves(1) };
}

export function obstacles(place: {
  trees: Tree[];
  areas: Area[];
  structures: Structure[];
}): Obstacle[] {
  const found: Omit<Obstacle, 'corners'>[] = [];
  for (const t of place.trees) {
    found.push({
      kind: 'tree',
      id: t.id,
      name: t.name,
      shape: { type: 'circle', cx: t.x, cy: t.y, r: t.canopyRadiusCm },
      topCm: t.heightCm,
      baseCm: crownBaseCm(t.heightCm),
      ...leafy(foliage.inLeaf, t.evergreen, treeDefaults(t).leafSeason),
    });
  }
  for (const a of place.areas) {
    const d = areaShade[a.kind];
    if (!d) continue;
    found.push({
      kind: 'area',
      id: a.id,
      name: a.name ?? (a.kind === 'hedge' ? 'Hedge' : 'Fence'),
      shape: a.shape,
      topCm: a.heightCm ?? d.heightCm,
      baseCm: 0,
      ...(a.kind === 'hedge'
        ? leafy(d.opacity, a.evergreen ?? false, hedgeDefaults(a).leafSeason)
        : solid(d.opacity)),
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
      ...solid(d.opacity),
    });
  }
  return found.filter((o) => o.topCm > 0).map((o) => ({ ...o, ...outlined(o.shape) }));
}

/** Whether something stands between a point on the ground and the sun. `dir` is towards the sun. */
export function isBehind(o: Obstacle, p: Vec, sun: SunPosition, dir: Vec): boolean {
  const rise = Math.tan(sun.altitudeDeg * RAD);
  return stretchesOver(o, p, dir).some(
    ([near, far]) => near * rise < o.topCm && far * rise > o.baseCm,
  );
}

/** Share of direct sun that reaches a point on the ground, 0 to 1. */
export function sunReaching(p: Vec, sun: SunPosition, dir: Vec, things: Obstacle[], date: ISODate) {
  if (sun.altitudeDeg <= 0) return 0;
  return things.reduce(
    (light, o) => (isBehind(o, p, sun, dir) ? light * (1 - o.opacity(date)) : light),
    1,
  );
}

/**
 * The share of a clear day's direct sun that shade keeps off some points on the ground, 0 to 1. It
 * counts energy, for what dries the soil, so low sun matters little.
 */
export function energyLost(
  points: Vec[],
  things: Obstacle[],
  plot: Pick<Plot, 'northBearingDeg' | 'location'>,
  date: ISODate,
): number {
  const lat = plot.location?.lat ?? DEFAULT_LATITUDE;
  let energy = 0;
  let open = 0;
  for (let h = 0.5; h < 24; h++) {
    const sun = sunPosition(lat, date, h);
    if (sun.altitudeDeg <= 0) continue;
    const dir = towards(sun.azimuthDeg, plot.northBearingDeg);
    const strength = Math.sin(sun.altitudeDeg * RAD);
    const light =
      points.reduce((sum, p) => sum + sunReaching(p, sun, dir, things, date), 0) /
      Math.max(1, points.length);
    energy += light * strength;
    open += strength;
  }
  return open === 0 ? 0 : 1 - energy / open;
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
