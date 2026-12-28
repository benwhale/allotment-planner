/**
 * What the things around a bed do to its water: roots that drink, leaves and walls that keep rain
 * off, roofs that keep it all off, and shade that slows drying.
 */
import { areaShade, structureShade } from '../../data/tables/shade';
import { monthOf } from '../dates';
import { bounds, contains, samplePoints, type Vec } from '../geometry';
import type { Area, Bed, Cover, ISODate, MonthDay, Plot, Structure, Tree } from '../types';
import { outlined, stretchesOver } from './ray';
import {
  leafFactor,
  type RootZone,
  rainWeight,
  rootsAbove,
  rootZones,
  uptakePerEt0,
} from './roots';
import { energyLost, near, obstacles, towards } from './sun';

export {
  leafFactor,
  type RootZone,
  rootsAbove,
  rootWeight,
  rootZones,
  uptakePerEt0,
} from './roots';
export { type Shadow, shadowsAt, solarHour, sunlitShare } from './shadows';
export {
  DEFAULT_LATITUDE,
  type Obstacle,
  obstacles,
  type SunPosition,
  sunPosition,
  sunReaching,
  towards,
} from './sun';
export {
  type BedSun,
  lackOfSun,
  type PartOfDay,
  type Shade,
  type SunLevel,
  summerSunOn,
  sunLevel,
  sunOnBed,
  sunThroughYear,
} from './sun-hours';
export {
  aboutHours,
  isShaded,
  litWords,
  MIDSUMMER,
  type ShadeWords,
  shadesInWords,
  shadesOverlap,
  sunInWords,
  sunOfMonth,
} from './sun-words';

/** Everything on the plot that is not a bed. */
export interface Surroundings {
  plot: Pick<Plot, 'northBearingDeg' | 'location' | 'household'>;
  trees: Tree[];
  areas: Area[];
  structures: Structure[];
}

/** The trees with their trunk in a bed. They grow there as much as anything that was sown. */
export const treesIn = <T extends Pick<Tree, 'x' | 'y'>>(
  bed: Pick<Bed, 'shape'>,
  trees: readonly T[],
): T[] => trees.filter((tree) => contains(bed.shape, tree));

export interface RootSource {
  kind: 'tree' | 'hedge';
  id: string;
  name: string;
  /**
   * Millimetres a day taken from under the bed, per mm of reference evapotranspiration, in full leaf
   * and from every depth.
   */
  uptakePerEt0: number;
  /** Share of rain caught before it reaches the bed, in full leaf and without leaves. */
  interceptionFrac: number;
  bareInterceptionFrac: number;
  leafSeason: readonly [MonthDay, MonthDay];
  evergreen: boolean;
}

export interface BedInfluences {
  roots: RootSource[];
  /** Share of rain kept off by the lee side of walls and fences. */
  rainShadowFrac: number;
  /** A tunnel, greenhouse or frame on the map that stands over the bed, and how much of it. */
  roof: { cover: Extract<Cover, 'polytunnel' | 'greenhouse' | 'coldframe'>; frac: number } | null;
  /** Share of the sun's energy lost to shade in each month, January first. */
  shadeByMonth: number[];
}

export const NO_INFLUENCES: BedInfluences = {
  roots: [],
  rainShadowFrac: 0,
  roof: null,
  shadeByMonth: new Array<number>(12).fill(0),
};

/** Points across a bed. Fine enough to see the edge of a canopy, coarse enough for a phone. */
const ROOT_CELLS = 9;
const SHADE_CELLS = 4;

export function influencesOnBed(bed: Pick<Bed, 'shape'>, around: Surroundings): BedInfluences {
  const points = samplePoints(bed.shape, ROOT_CELLS);
  if (points.length === 0) return NO_INFLUENCES;
  const mean = (value: (p: Vec) => number) =>
    points.reduce((sum, p) => sum + value(p), 0) / points.length;

  const roots = rootZones(around)
    .filter((zone) => reaches(zone, bed))
    .map((zone) => {
      const underLeaves = mean((p) => rainWeight(zone, p));
      return {
        kind: zone.kind,
        id: zone.id,
        name: zone.name,
        uptakePerEt0: mean((p) => uptakePerEt0(zone, p)),
        interceptionFrac: zone.interceptionFrac * underLeaves,
        bareInterceptionFrac: zone.bareInterceptionFrac * underLeaves,
        leafSeason: zone.leafSeason,
        evergreen: zone.evergreen,
      };
    })
    .filter((source) => source.uptakePerEt0 > 0.001 || source.interceptionFrac > 0.001);

  return {
    roots,
    rainShadowFrac: rainShadow(points, around),
    roof: roofOver(points, around.structures),
    shadeByMonth: shadeByMonth(bed, around),
  };
}

export interface InfluenceOnDate {
  /** Summed over all sources, mm a day per mm of reference evapotranspiration, from every depth. */
  uptakePerEt0: number;
  /** Share of rain that never reaches the bed. A roof on the map is separate. */
  rainLostFrac: number;
  shadeFrac: number;
  bySource: { kind: 'tree' | 'hedge'; id: string; uptakePerEt0: number }[];
}

/** The influences on one day. In winter bare trees do not drink, but a bare hedge still catches rain. */
export function influenceOn(influences: BedInfluences, date: ISODate): InfluenceOnDate {
  let rainKept = 1 - influences.rainShadowFrac;
  let total = 0;
  const bySource: InfluenceOnDate['bySource'] = [];
  for (const source of influences.roots) {
    const leaf = leafFactor(source, date);
    rainKept *= 1 - source.interceptionFrac * leaf - source.bareInterceptionFrac * (1 - leaf);
    if (leaf === 0) continue;
    total += source.uptakePerEt0 * leaf;
    bySource.push({ kind: source.kind, id: source.id, uptakePerEt0: source.uptakePerEt0 * leaf });
  }
  return {
    uptakePerEt0: total,
    rainLostFrac: 1 - rainKept,
    shadeFrac: influences.shadeByMonth[monthOf(date) - 1] ?? 0,
    bySource,
  };
}

/** The depth to which a usual vegetable roots. */
const CROP_ROOTS_CM = 50;

/**
 * Beds a tree or hedge drinks from, most affected first: its share of all the water that goes from
 * the top half metre when the bed is full of growing crops and the tree is in full leaf. Its roots
 * can reach a bed that is not in the list, because less than 1% is not worth a mention.
 */
export function bedsDrawnOnBy(
  sourceId: string,
  beds: readonly Pick<Bed, 'id' | 'shape'>[],
  around: Surroundings,
): { bedId: string; sharePct: number }[] {
  const zone = rootZones(around).find((z) => z.id === sourceId);
  if (!zone) return [];
  return beds
    .filter((bed) => reaches(zone, bed))
    .map((bed) => {
      const points = samplePoints(bed.shape, ROOT_CELLS);
      const total = points.reduce((sum, p) => sum + uptakePerEt0(zone, p), 0);
      const uptake = (rootsAbove(CROP_ROOTS_CM) * total) / Math.max(1, points.length);
      // A full crop uses about as much as the reference grass: 1 mm per mm of ET0.
      return { bedId: bed.id, sharePct: (100 * uptake) / (1 + uptake) };
    })
    .filter((b) => b.sharePct >= 1)
    .sort((a, b) => b.sharePct - a.sharePct);
}

function reaches(zone: RootZone, bed: Pick<Bed, 'shape'>): boolean {
  const a = bounds(zone.shape);
  const b = bounds(bed.shape);
  const s = Math.max(zone.spreadCm, zone.interceptionCm);
  return a.x - s < b.x + b.w && a.x + a.w + s > b.x && a.y - s < b.y + b.h && a.y + a.h + s > b.y;
}

/** Rain comes with the south-westerly wind, so walls keep it off the ground to their north-east. */
const WET_WIND_BEARING = 225;
const RAIN_SHADOW_CM = 50;
const RAIN_SHADOW_LOSS = 0.5;
/** Lower things than this do not throw a rain shadow worth counting. */
const RAIN_SHADOW_MIN_HEIGHT_CM = 120;

function rainShadow(points: Vec[], { plot, areas, structures }: Surroundings): number {
  const upwind = towards(WET_WIND_BEARING, plot.northBearingDeg);
  const walls = [
    ...areas
      .filter((a) => a.kind === 'fence')
      .map((a) => ({ shape: a.shape, height: a.heightCm ?? areaShade.fence?.heightCm ?? 0 })),
    ...structures
      .filter((s) => s.kind === 'shed' || s.kind === 'greenhouse' || s.kind === 'polytunnel')
      .map((s) => ({ shape: s.shape, height: s.heightCm ?? structureShade[s.kind].heightCm })),
  ]
    .filter((w) => w.height >= RAIN_SHADOW_MIN_HEIGHT_CM)
    .map((w) => outlined(w.shape));
  if (walls.length === 0) return 0;

  const sheltered = points.filter((p) =>
    walls.some((wall) => {
      const [gap] = stretchesOver(wall, p, upwind)[0] ?? [];
      // A gap of nothing is inside a tunnel, which is a roof and not a shadow.
      return gap !== undefined && gap > 0 && gap <= RAIN_SHADOW_CM;
    }),
  );
  return (RAIN_SHADOW_LOSS * sheltered.length) / points.length;
}

function roofOver(points: Vec[], structures: Structure[]): BedInfluences['roof'] {
  let best: BedInfluences['roof'] = null;
  for (const s of structures) {
    if (s.kind !== 'polytunnel' && s.kind !== 'greenhouse' && s.kind !== 'coldframe') continue;
    const frac = points.filter((p) => contains(s.shape, p)).length / points.length;
    if (frac > (best?.frac ?? 0.05)) best = { cover: s.kind, frac };
  }
  return best;
}

function shadeByMonth(bed: Pick<Bed, 'shape'>, around: Surroundings): number[] {
  const things = near(obstacles(around), bed.shape);
  if (things.length === 0) return NO_INFLUENCES.shadeByMonth;
  const points = samplePoints(bed.shape, SHADE_CELLS);
  return Array.from({ length: 12 }, (_, m) => {
    const middle = `2026-${String(m + 1).padStart(2, '0')}-15`; // any year: only the day matters
    return energyLost(points, things, around.plot, middle);
  });
}
