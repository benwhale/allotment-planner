/**
 * One column of soil and what a day does to it (research 03 §2.2). The state is kept as the share
 * of the water in reach that has gone, so it carries over when roots deepen or crops change.
 */
import type { Bed, Cover, SoilCheck, WateringMethod } from '../types';
import type { Demand } from './crop-demand';
import type { Patch } from './patches';
import { type BedSurface, blocksRain } from './surface';
import type { DayWeather } from './timeline';

/** Share of poured water that reaches the roots. */
export const EFFICIENCY: Record<WateringMethod, number> = { can: 0.9, hose: 0.8, drip: 0.95 };

/** Drying under each cover, against the open. */
const COVER_DRYING: Record<Cover, number> = {
  open: 1,
  fleece: 0.85,
  mesh: 0.85,
  cloche: 0.85,
  coldframe: 0.85,
  polytunnel: 0.7,
  greenhouse: 0.7,
};
/** Share of rain that gets through fleece and mesh. */
const POROUS_COVER_RAIN = 0.8;
const EXPOSURE_DRYING: Record<Bed['exposure'], number> = {
  sheltered: 0.95, // estimate: the research only gives a figure for exposed beds
  normal: 1,
  exposed: 1.1,
};
/** Drying saved by full shade. */
const SHADE_SAVING = 0.4;
/** Drying saved by mulch on ground with no leaves over it. */
const MULCH_SAVING = 0.25;

/** Showers below this wet the leaves and the crust, not the roots. */
const LIGHT_RAIN_MM = 2;
/** On clay and slopes, half of the rain above this runs off. */
const HEAVY_RAIN_MM = 25;

/** Seeds and small plants live in the top few centimetres, which can dry past wilting point. */
const TOP_LAYER = { sownCm: 5, plantedCm: 10, extraWater: 1.3, comfortableShare: 0.4 };

/** What "dry" and "moist" mean when the user has felt the soil, on the dryness scale. */
const CHECKED: Record<SoilCheck['state'], number> = { wet: 0, moist: 0.5, dry: 1.05 };

/** The weather as it reaches one bed on one day. */
export interface Conditions {
  weather: DayWeather;
  surface: BedSurface;
  /** Multiplier on evapotranspiration from cover, roof, wind and shade. */
  drying: number;
  /** Rain that lands on the soil, and the part of it that sinks to the roots. */
  rainOnSoilMm: number;
  rainToRootsMm: number;
  /** What keeps the rain off altogether, if anything does. */
  shelter: Cover | null;
  /** Tree and hedge roots, mm a day before the soil runs short. */
  treeMm: number;
  trees: { kind: 'tree' | 'hedge'; id: string; mm: number }[];
}

export function conditionsFor(input: {
  weather: DayWeather;
  bed: Pick<Bed, 'soil' | 'slope' | 'exposure'>;
  surface: BedSurface;
  around: {
    uptakePerEt0: number;
    rainLostFrac: number;
    shadeFrac: number;
    bySource: { kind: 'tree' | 'hedge'; id: string; uptakePerEt0: number }[];
  };
  roof: { cover: Cover; frac: number } | null;
}): Conditions {
  const { weather, bed, surface, around } = input;
  const covered = blocksRain(surface.cover);
  // A cover put on by hand inside a tunnel does not dry the bed twice.
  const roof = covered ? null : input.roof;
  const roofDrying = roof ? 1 - roof.frac * (1 - COVER_DRYING[roof.cover]) : 1;

  let rain = covered ? 0 : weather.rainMm * (1 - around.rainLostFrac) * (1 - (roof?.frac ?? 0));
  if (surface.cover === 'fleece' || surface.cover === 'mesh') rain *= POROUS_COVER_RAIN;
  let toRoots = rain < LIGHT_RAIN_MM ? 0 : rain;
  if (toRoots > HEAVY_RAIN_MM && (bed.soil === 'clay' || bed.slope)) {
    toRoots = HEAVY_RAIN_MM + (toRoots - HEAVY_RAIN_MM) / 2;
  }
  return {
    weather,
    surface,
    drying:
      COVER_DRYING[surface.cover] *
      roofDrying *
      EXPOSURE_DRYING[bed.exposure] *
      (1 - SHADE_SAVING * around.shadeFrac),
    rainOnSoilMm: rain,
    rainToRootsMm: toRoots,
    shelter: covered ? surface.cover : roof && roof.frac > 0.5 ? roof.cover : null,
    treeMm: around.uptakePerEt0 * weather.et0Mm,
    trees: around.bySource.map((s) => ({
      kind: s.kind,
      id: s.id,
      mm: s.uptakePerEt0 * weather.et0Mm,
    })),
  };
}

export interface ColumnDay {
  index: number;
  demand: Demand;
  /** Water the soil can hold in reach of the roots, and how much of it can go before stress. */
  tawMm: number;
  rawMm: number;
  topMm: number;
  cropMm: number;
  /** Share of what the trees wanted that the soil could give. */
  treeShare: number;
  deep: number;
  top: number;
  dryness: number;
}

export interface Column {
  /** Null for the bed as a whole. */
  patch: Patch | null;
  areaM2: number;
  /** Shares gone, 0 to 1: from the root zone, and from the top layer. */
  deep: number;
  top: number;
  /** Average daily use over about a week. Fast use brings stress on sooner. */
  recentUseMm: number | null;
  days: ColumnDay[];
}

export function newColumn(patch: Patch | null, areaM2: number, from?: Column): Column {
  return {
    patch,
    areaM2,
    deep: from?.deep ?? 0,
    top: from?.top ?? 0,
    recentUseMm: null,
    days: [],
  };
}

/** Rain in, crop and tree use out. Adds the day to the column; watering and checks come after. */
export function passDay(
  column: Column,
  index: number,
  demand: Demand,
  soil: { awcMmPerCm: number; depthCm: number },
  day: Conditions,
): void {
  const rootCm = Math.min(demand.rootCm, soil.depthCm);
  const tawMm = soil.awcMmPerCm * rootCm;
  const topCm = demand.young === 'planted' ? TOP_LAYER.plantedCm : TOP_LAYER.sownCm;
  const topMm = soil.awcMmPerCm * Math.min(topCm, soil.depthCm) * TOP_LAYER.extraWater;

  const mulch = day.surface.mulch === 'none' ? 1 : 1 - MULCH_SAVING * (1 - demand.canopy);
  const open = day.weather.et0Mm * day.drying * mulch;
  const wanted = open * demand.kc;
  column.recentUseMm = column.recentUseMm ?? wanted;
  column.recentUseMm += (wanted - column.recentUseMm) / 7;
  // FAO-56: stress starts sooner when the crop is drinking fast.
  const p = clamp(demand.depletionP + 0.04 * (5 - column.recentUseMm), 0.1, 0.8);
  const rawMm = p * tawMm;

  const ease = supply(column.deep, p);
  const cropMm = wanted * ease;
  const lost = cropMm + day.treeMm * ease - day.rainToRootsMm;
  column.deep = clamp(column.deep + lost / tawMm, 0, 1);

  const evaporated = open * (1 - demand.canopy) * supply(column.top, TOP_LAYER.comfortableShare);
  column.top = clamp(column.top + (evaporated - day.rainOnSoilMm) / topMm, 0, 1);

  column.days.push({
    index,
    demand,
    tawMm,
    rawMm,
    topMm,
    cropMm,
    treeShare: ease,
    deep: column.deep,
    top: column.top,
    dryness: 0,
  });
  settle(column);
}

/** Plants draw freely until the easy water is gone, then less and less (FAO-56 equation 84). */
function supply(gone: number, easyShare: number): number {
  return gone <= easyShare ? 1 : Math.max(0, (1 - gone) / (1 - easyShare));
}

/** Millimetres that would fill the column again. For young plants the top layer may need more. */
export function missingMm(day: Pick<ColumnDay, 'demand' | 'tawMm' | 'topMm' | 'deep' | 'top'>) {
  const deep = day.deep * day.tawMm;
  return day.demand.young ? Math.max(deep, day.top * day.topMm) : deep;
}

/**
 * Shares poured water out over columns. It goes where it is needed, as it does when someone waters
 * plants, so a full soak fills every column and a light one helps the driest most.
 */
export function pour(columns: Column[], usefulLitres: number): void {
  const total = columns.reduce((sum, c) => sum + missingMm(today(c)) * c.areaM2, 0);
  if (total <= 0) return;
  const share = Math.min(1, usefulLitres / total);
  for (const c of columns) {
    const day = today(c);
    const mm = missingMm(day) * share;
    c.deep = Math.max(0, c.deep - mm / day.tawMm);
    c.top = Math.max(0, c.top - mm / day.topMm);
    settle(c);
  }
}

/** The user felt the soil, which beats whatever was worked out. */
export function applyCheck(column: Column, state: SoilCheck['state']): void {
  const day = today(column);
  column.deep = Math.min(1, (CHECKED[state] * day.rawMm) / day.tawMm);
  column.top = Math.min(1, CHECKED[state] * TOP_LAYER.comfortableShare);
  settle(column);
}

function settle(column: Column): void {
  const day = today(column);
  day.deep = column.deep;
  day.top = column.top;
  const deep = (day.deep * day.tawMm) / day.rawMm;
  day.dryness = day.demand.young ? Math.max(deep, day.top / TOP_LAYER.comfortableShare) : deep;
}

function today(column: Column): ColumnDay {
  const day = column.days.at(-1);
  if (!day) throw new Error('This column of soil has no days yet');
  return day;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
