/** Which plants a cold night would harm where they stand. */
import type { Cover, Crop } from '../types';
import { AIR_FROST_C, GRASS_FROST_C } from './climate';
import type { FrostNight } from './outlook';

/** RHS: heavy fleece keeps off about 2 °C of frost. The rest are taken to do about the same. */
const COVER_WARMTH_C: Record<Cover, number> = {
  open: 0,
  mesh: 0,
  fleece: 2,
  cloche: 2,
  coldframe: 2,
  polytunnel: 2,
  greenhouse: 2,
};

/**
 * Whether a night from `frostOutlook` would harm a plant that is up and growing. Frost on the grass
 * is enough to harm a tender plant in the open, and so is a risk of it. A half-hardy one stands that
 * and is harmed by frost in the air. For a crop with a variety, pass what `withVariety` gives.
 */
export function isHarmedBy(
  { tMinC }: Pick<FrostNight, 'tMinC'>,
  { hardiness }: Pick<Crop, 'hardiness'>,
  cover: Cover,
): boolean {
  if (hardiness === 'hardy') return false;
  const warmthC = COVER_WARMTH_C[cover];
  const isTender = hardiness === 'tender';
  if (isTender && warmthC === 0) return true;
  return tMinC <= (isTender ? GRASS_FROST_C : AIR_FROST_C) - warmthC;
}
