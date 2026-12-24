/** What holds a planting up. */
import type { Crop, Planting, Support } from '../types';

/**
 * The support that goes up for a planting: the one that was picked for it, or else the usual one.
 * `crop` is the crop with what its variety changes, because a bush tomato stands by itself.
 */
export function supportOf(
  planting: Pick<Planting, 'support'>,
  { height, supports = [] }: Pick<Crop, 'height' | 'supports'>,
  /** Its host holds it up, as sweetcorn does for beans. */
  climbsHost = false,
): Support {
  if (planting.support) return planting.support;
  if (climbsHost || !height.needsSupport) return 'none';
  return supports[0] ?? 'canes';
}
