/** The parts of a bed that its plantings stand on. */
import { area } from '../geometry';
import type { Bed, Crop, ISODate, Planting } from '../types';
import {
  type CropLookup,
  type Demand,
  type GroundSpell,
  groundSpell,
  isInGround,
} from './crop-demand';

export interface Patch {
  planting: Planting;
  crop: Crop | undefined;
  spell: GroundSpell;
  /** Share of the bed, before allowing for overlaps. */
  share: number;
}

/** Plantings that are, were or will be in this bed's ground. */
export function patchesOf(bed: Bed, plantings: Planting[], cropOf: CropLookup): Patch[] {
  const whole = area(bed.shape);
  return plantings.flatMap((planting) => {
    if (planting.bedId !== bed.id) return [];
    const crop = cropOf(planting.cropId);
    const spell = groundSpell(planting, crop);
    if (!spell) return [];
    const share = planting.region ? Math.min(1, area(planting.region) / whole) : 1;
    return [{ planting, crop, spell, share }];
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
  const planted = crops.reduce((sum, c) => sum + c.share, 0);
  const scale = planted > 1 ? 1 / planted : 1; // plantings may overlap
  const bare = Math.max(0, 1 - planted);
  const mix = (of: (d: Demand) => number, onBare: number) =>
    crops.reduce((sum, c) => sum + of(c.demand) * c.share * scale, onBare * bare);
  return {
    kc: mix((d) => d.kc, isDamp ? BARE.kcDamp : BARE.kcDry),
    canopy: mix((d) => d.canopy, 0),
    rootCm: mix((d) => d.rootCm, BARE.rootCm),
    depletionP: mix((d) => d.depletionP, BARE.depletionP),
    young: null,
    criticalStage: null,
  };
}
