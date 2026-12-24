/**
 * Every texture, and which ones a piece of ground wears. See `README.md` for how the map lays
 * them: a flat fill of the base first, then each texture's marks as a pattern over it.
 */
import type { Cover, Mulch, Surface } from '../../domain/types';
import { fleece, glass, mesh } from './covers';
import { fabric, grass, gravel, hedge, paving, water, woodchip } from './ground';
import { membrane, mulchCompost, mulchStraw, mulchWoodchip } from './mulch';
import { manured, soil, soilDry, soilWet, weedy } from './soil';
import type { BasePaint, Texture } from './tile';

export const textures = {
  soil,
  soilWet,
  soilDry,
  manured,
  weedy,
  mulchCompost,
  mulchStraw,
  mulchWoodchip,
  membrane,
  fleece,
  mesh,
  glass,
  grass,
  woodchip,
  gravel,
  paving,
  fabric,
  hedge,
  water,
} as const;
export type TextureKey = keyof typeof textures;
export const TEXTURE_KEYS = Object.keys(textures) as TextureKey[];

export type { BasePaint, Texture };

/** A flat colour and the textures whose marks go over it, bottom first. */
export interface Ground {
  base: BasePaint;
  marks: readonly TextureKey[];
}

/** Paths, lawns and the plot's own ground. */
export function surfaceGround(surface: Surface): Ground {
  return { base: textures[surface].base, marks: [surface] };
}

/** A hedge seen from above, and a pond. */
export const hedgeGround: Ground = { base: 'hedge', marks: ['hedge'] };
export const pondGround: Ground = { base: 'water', marks: ['water'] };

/** How wet a bed is, in the map's words: 'soon' and 'today' are when it next needs water. */
export type Moisture = 'wet' | 'fine' | 'soon' | 'today';

/** What a bed's ground shows. A bed's look on the map (`BedLook`) fits as it is. */
export interface BedGround {
  moisture?: Moisture;
  manured?: boolean;
  weedy?: boolean;
  mulch?: Mulch;
}

const MULCHES: Record<Exclude<Mulch, 'none'>, TextureKey> = {
  compost: 'mulchCompost',
  straw: 'mulchStraw',
  woodchip: 'mulchWoodchip',
  membrane: 'membrane',
};

/**
 * The ground of a bed. The tone of the soil says how much water it has and nothing else, so that
 * a dark bed is always a wet one. What has been done to the bed is told by its marks: a mulch if it
 * has one, or else manure, or else the marks of the soil itself. Weeds come up through them all.
 *
 * `base` has three tones. The map may draw a fourth of its own between `soil` and `soilDry` for a
 * bed that will need water soon.
 */
export function bedGround({ moisture, manured, weedy, mulch }: BedGround): Ground {
  const state = moisture === 'wet' ? 'soilWet' : moisture === 'today' ? 'soilDry' : 'soil';
  const dressing = mulch && mulch !== 'none' ? MULCHES[mulch] : manured ? 'manured' : state;
  return { base: state, marks: weedy ? [dressing, 'weedy'] : [dressing] };
}

/**
 * The hatch to lay over the crops of a covered bed, in the plate colour. Glass and clear plastic
 * share one: a cloche, a cold frame, a tunnel and a greenhouse all look alike from above.
 */
export function coverTexture(cover: Cover): TextureKey | undefined {
  if (cover === 'open') return undefined;
  return cover === 'fleece' || cover === 'mesh' ? cover : 'glass';
}
