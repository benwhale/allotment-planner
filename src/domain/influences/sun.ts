/**
 * Where the sun is and what stands in its way. A simple estimate from height, distance and bearing:
 * flat ground, clear sky, solar time.
 */
import { areaShade, CROWN_BASE_SHARE, foliage, structureShade } from '../../data/tables/shade';
import { hedgeDefaults, treeDefaults } from '../../data/tables/trees';
import { dayOfYear } from '../dates';
import { bounds, contains, outline, type Vec } from '../geometry';
import type { Area, ISODate, Plot, Shape, Structure, Tree } from '../types';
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

export interface Obstacle {
  kind: 'tree' | 'area' | 'structure';
  id: string;
  name: string;
  shape: Shape;
  topCm: number;
  /** Sun can pass below this, as it does under a tree's crown. */
  baseCm: number;
  /** Share of direct sun stopped on a date. */
  opacity: (date: ISODate) => number;
  outline: Vec[];
}

export function obstacles(place: {
  trees: Tree[];
  areas: Area[];
  structures: Structure[];
}): Obstacle[] {
  const leafy = (evergreen: boolean, leafSeason: readonly [string, string]) => (date: ISODate) =>
    foliage.bare + (foliage.inLeaf - foliage.bare) * leafFactor({ evergreen, leafSeason }, date);

  const found: Omit<Obstacle, 'outline'>[] = [];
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
  return found
    .filter((o) => o.topCm > 0)
    .map((o) => ({ ...o, outline: o.shape.type === 'circle' ? [] : outline(o.shape) }));
}

/** The stretches of a ray from `p` that lie over a shape, as distances from `p`. */
function crossings(o: Obstacle, p: Vec, dir: Vec): [number, number][] {
  if (o.shape.type === 'circle') {
    const { cx, cy, r } = o.shape;
    const along = (cx - p.x) * dir.x + (cy - p.y) * dir.y;
    const off = (cx - p.x) * dir.y - (cy - p.y) * dir.x;
    if (Math.abs(off) >= r) return [];
    const half = Math.sqrt(r * r - off * off);
    return along + half <= 0 ? [] : [[Math.max(0, along - half), along + half]];
  }
  const hits: number[] = contains(o.shape, p) ? [0] : [];
  for (const [i, a] of o.outline.entries()) {
    const b = o.outline[(i + 1) % o.outline.length] as Vec;
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const cross = dir.x * ey - dir.y * ex;
    if (Math.abs(cross) < 1e-9) continue;
    const t = ((a.x - p.x) * ey - (a.y - p.y) * ex) / cross;
    const u = ((a.x - p.x) * dir.y - (a.y - p.y) * dir.x) / cross;
    if (t > 1e-6 && u >= 0 && u < 1) hits.push(t);
  }
  hits.sort((a, b) => a - b);
  const spans: [number, number][] = [];
  for (let i = 0; i + 1 < hits.length; i += 2)
    spans.push([hits[i] as number, hits[i + 1] as number]);
  return spans;
}

/** Share of direct sun that reaches a point on the ground, 0 to 1. */
export function sunReaching(p: Vec, sun: SunPosition, dir: Vec, things: Obstacle[], date: ISODate) {
  if (sun.altitudeDeg <= 0) return 0;
  const rise = Math.tan(sun.altitudeDeg * RAD);
  let light = 1;
  for (const o of things) {
    const blocked = crossings(o, p, dir).some(
      ([near, far]) => near * rise < o.topCm && far * rise > o.baseCm,
    );
    if (blocked) light *= 1 - o.opacity(date);
  }
  return light;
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
