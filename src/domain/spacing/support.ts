/** What holds a planting up. */
import type { Crop, Planting, Support } from '../types';

/**
 * The support that goes up for a planting: the one that was picked for it, or else the usual one.
 * `crop` is the crop with what its variety changes, because a bush tomato stands by itself.
 * `climbsHost` is for one that another crop holds up, as sweetcorn does for beans. `companyOf` in
 * domain/sharing says so with the way 'climbs', for as long as `hostOf` finds that other crop.
 */
export function supportOf(
  planting: Pick<Planting, 'support'>,
  { height, supports = [] }: Pick<Crop, 'height' | 'supports'>,
  climbsHost: boolean,
): Support {
  if (planting.support) return planting.support;
  if (climbsHost || !height.needsSupport) return 'none';
  return supports[0] ?? 'canes';
}
