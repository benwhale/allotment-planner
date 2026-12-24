/**
 * Water taken by trees and hedges from the ground around them (research 03 §3.2).
 *
 * A tree drinks in proportion to its canopy and draws that water from a root zone that reaches
 * `spreadCm` beyond it: evenly under the canopy, then fading in a straight line to nothing.
 * A hedge is the same thing with a long canopy, so one formula serves both.
 */
import { hedgeDefaults, treeDefaults } from '../../data/tables/trees';
import { daysBetween, inYearlyWindow, onYear, yearOf } from '../dates';
import { area, distanceToShape, outline, type Vec } from '../geometry';
import type { Area, ISODate, MonthDay, Shape, Tree } from '../types';

export interface RootZone {
  kind: 'tree' | 'hedge';
  id: string;
  name: string;
  /** The canopy. Roots take most from the ground under it. */
  shape: Shape;
  /** How far roots reach beyond the canopy. */
  spreadCm: number;
  /** Litres a day the plant uses per mm of reference evapotranspiration, in full leaf. */
  litresPerEt0: number;
  /** Share of the rain that the leaves keep off the ground under them, and the bare twigs alone. */
  interceptionFrac: number;
  bareInterceptionFrac: number;
  /** How far beyond the canopy rain is kept off. It fades in a straight line to nothing there. */
  interceptionCm: number;
  leafSeason: readonly [MonthDay, MonthDay];
  evergreen: boolean;
}

/** How roots thin out with depth under temperate broadleaved trees (Jackson and others 1996). */
const ROOT_DEPTH_COEFFICIENT = 0.966;

/**
 * The share of a tree's roots that is above a depth, and so the share of its water that comes from
 * there: 65% above 30 cm, 82% above 50 cm and 97% above a metre.
 */
export const rootsAbove = (depthCm: number): number => 1 - ROOT_DEPTH_COEFFICIENT ** depthCm;

export function treeRoots(tree: Tree): RootZone {
  const d = treeDefaults(tree);
  const shape: Shape = { type: 'circle', cx: tree.x, cy: tree.y, r: tree.canopyRadiusCm };
  return {
    kind: 'tree',
    id: tree.id,
    name: tree.name,
    shape,
    spreadCm: Math.max(0, d.rootFactor - 1) * tree.canopyRadiusCm,
    litresPerEt0: d.kc * squareMetres(area(shape)),
    interceptionFrac: d.interceptionFrac,
    bareInterceptionFrac: 0,
    interceptionCm: 0,
    leafSeason: d.leafSeason,
    evergreen: tree.evergreen,
  };
}

export function hedgeRoots(hedge: Area): RootZone {
  const d = hedgeDefaults(hedge);
  const heightCm = hedge.heightCm ?? d.heightCm;
  // For a long strip this is half its width.
  const middleCm = area(hedge.shape) / perimeter(hedge.shape);
  return {
    kind: 'hedge',
    id: hedge.id,
    name: hedge.name ?? 'Hedge',
    shape: hedge.shape,
    spreadCm: d.rootStripFactor * heightCm,
    litresPerEt0: d.kc * squareMetres(area(hedge.shape)),
    interceptionFrac: d.interceptionFrac,
    bareInterceptionFrac: hedge.evergreen ? d.interceptionFrac : d.bareInterceptionFrac,
    interceptionCm: Math.max(0, heightCm - middleCm),
    leafSeason: d.leafSeason,
    evergreen: hedge.evergreen ?? false,
  };
}

/** Every tree and hedge on the plot that draws water. The map draws the same zones. */
export function rootZones(place: { trees: Tree[]; areas: Area[] }): RootZone[] {
  return [
    ...place.trees.map(treeRoots),
    ...place.areas.filter((a) => a.kind === 'hedge').map(hedgeRoots),
  ];
}

/** 1 under the canopy, fading in a straight line to 0 at `reachCm` beyond it. */
function fading(shape: Shape, reachCm: number, p: Vec): number {
  const d = distanceToShape(shape, p);
  if (d === 0) return 1;
  return d >= reachCm ? 0 : 1 - d / reachCm;
}

/** How strongly a root zone draws on a point: 1 under the canopy, 0 beyond the roots. */
export const rootWeight = (zone: RootZone, p: Vec): number => fading(zone.shape, zone.spreadCm, p);

/** How much of what the canopy keeps off is kept off a point: 1 under it, 0 out in the open. */
export const rainWeight = (zone: RootZone, p: Vec): number =>
  fading(zone.shape, zone.interceptionCm, p);

/**
 * Millimetres a day taken from the soil at a point, per mm of reference evapotranspiration, in full
 * leaf and from every depth. Summed over the whole zone this gives back the plant's demand. What
 * comes from within reach of a crop is `rootsAbove` the depth of its roots.
 */
export function uptakePerEt0(zone: RootZone, p: Vec): number {
  const weight = rootWeight(zone, p);
  return weight === 0 ? 0 : (weight * zone.litresPerEt0) / weightedAreaM2(zone);
}

/**
 * The root zone's area with each part counted by its weight. For a canopy of area A and edge P with
 * roots reaching S beyond it: A + P·S/2 + πS²/3. For a circle this is the π(Rc² + Rc·Rr + Rr²)/3 of
 * the research.
 */
function weightedAreaM2(zone: RootZone): number {
  const s = zone.spreadCm;
  const cm2 = area(zone.shape) + (perimeter(zone.shape) * s) / 2 + (Math.PI * s ** 2) / 3;
  return squareMetres(cm2);
}

function perimeter(shape: Shape): number {
  if (shape.type === 'circle') return 2 * Math.PI * shape.r;
  const points = outline(shape);
  return points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length] as Vec;
    return sum + Math.hypot(q.x - p.x, q.y - p.y);
  }, 0);
}

const squareMetres = (cm2: number) => cm2 / 10_000;

const LEAF_OUT_DAYS = 30;
const LEAF_FALL_DAYS = 45;

/**
 * How much leaf there is on a date, 0 to 1. Leaves open over about a month from half strength and
 * fade over the last six weeks, as FAO-56's early and late coefficients for orchards do.
 */
export function leafFactor(
  { evergreen, leafSeason }: Pick<RootZone, 'evergreen' | 'leafSeason'>,
  date: ISODate,
): number {
  if (evergreen) return 1;
  if (!inYearlyWindow(date, leafSeason)) return 0;
  const [from, to] = leafSeason;
  const year = yearOf(date);
  const since = daysBetween(onYear(from, year), date);
  const left = daysBetween(date, onYear(to, year));
  // A season that runs over new year has no clear opening or closing here, so it stays full.
  if (since < 0 || left < 0) return 1;
  return Math.min(1, 0.5 + (0.5 * since) / LEAF_OUT_DAYS, 0.5 + (0.5 * left) / LEAF_FALL_DAYS);
}
