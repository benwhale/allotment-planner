/** The parts of a bed that its plantings stand on. */
import { area, contains, localBedShape, samplePoints } from '../geometry';
import type { Bed, Crop, Harvest, ISODate, Planting } from '../types';
import {
  type CropLookup,
  type Demand,
  type GroundSpell,
  groundSpell,
  isInGround,
  ripeningDay,
} from './crop-demand';

export interface Patch {
  planting: Planting;
  crop: Crop | undefined;
  spell: GroundSpell;
  /** The day from which it is left dry to ripen, for crops that want that. */
  ripensFrom: ISODate | null;
  /** Share of the bed it covers, shared ground included. */
  share: number;
  /** Which points of a grid over the bed it stands on, for telling where plantings overlap. */
  cells: number[];
}

const GRID = 24;
/** The roots of a single plant reach at least this far, about a spade's width each way. */
const LEAST_GROUND_CM2 = 20 * 20;

/** Plantings that are, were or will be in this bed's ground. */
export function patchesOf(
  bed: Bed,
  plantings: Planting[],
  cropOf: CropLookup,
  today: ISODate,
  harvests?: readonly Harvest[],
): Patch[] {
  const whole = area(bed.shape);
  const points = samplePoints(localBedShape(bed.shape), GRID);
  return plantings.flatMap((planting) => {
    if (planting.bedId !== bed.id) return [];
    const crop = cropOf(planting.cropId);
    const spell = groundSpell(planting, crop, today, { cover: bed.cover, harvests });
    if (!spell) return [];
    const { region } = planting;
    const share = region ? Math.min(1, Math.max(LEAST_GROUND_CM2, area(region)) / whole) : 1;
    const cells = points.flatMap((p, i) => (!region || contains(region, p) ? [i] : []));
    const ripensFrom = ripeningDay(planting, crop, today);
    return [{ planting, crop, spell, ripensFrom, share, cells }];
  });
}

/**
 * The share of the bed that each planting has to itself. Ground under several plantings, such as
 * lettuces between the parsnips, is split between them, so the shares never add up to more than one.
 */
export function ownShares(patches: Patch[]): number[] {
  if (patches.length === 1) return patches.map((p) => p.share);
  const crowd = new Map<number, number>();
  for (const p of patches) for (const c of p.cells) crowd.set(c, (crowd.get(c) ?? 0) + 1);
  return patches.map((p) => {
    if (p.cells.length === 0) return p.share; // too small for the grid to see
    const kept = p.cells.reduce((sum, c) => sum + 1 / (crowd.get(c) ?? 1), 0) / p.cells.length;
    return p.share * kept;
  });
}

export function presentOn(patches: Patch[], date: ISODate): Patch[] {
  return patches.filter((p) => isInGround(p.spell, date));
}

/** Bare soil: a crust that dries fast after rain and then slowly, down to about a spade's depth. */
const BARE = { rootCm: 30, depletionP: 0.5, kcDamp: 0.35, kcDry: 0.15 };

/** The bed as a whole: its crops by their share of the ground, and bare soil for the rest. */
export function wholeBedDemand(
  crops: { share: number; demand: Demand }[],
  isDamp: boolean,
): Demand {
  const bare = Math.max(0, 1 - crops.reduce((sum, c) => sum + c.share, 0));
  const mix = (of: (d: Demand) => number, onBare: number) =>
    crops.reduce((sum, c) => sum + of(c.demand) * c.share, onBare * bare);
  return {
    kc: mix((d) => d.kc, isDamp ? BARE.kcDamp : BARE.kcDry),
    canopy: mix((d) => d.canopy, 0),
    rootCm: mix((d) => d.rootCm, BARE.rootCm),
    depletionP: mix((d) => d.depletionP, BARE.depletionP),
    young: null,
    leaveDry: null,
  };
}
