/** How one crop can use the ground of another, going by how each of them grows. */
import type { Layout, Way } from '../spacing';
import type { Crop } from '../types';

type Build = Pick<Crop, 'id' | 'glyph' | 'height' | 'spreadCm'>;

/** Its stems are stout enough for beans to go up. */
export const canCarry = (crop: Build): boolean =>
  crop.glyph === 'sweetcorn' || crop.id === 'sunflower';

/** It winds its way up what stands beside it. Peas hold on with tendrils, and stay low. */
export const isClimber = (crop: Build): boolean =>
  crop.glyph === 'legume-climbing' && crop.height.cm >= 150;

/** Tall enough for a crop to sprawl below. */
const TALL_CM = 150;

/** It creeps over the ground, wider than it is tall. */
export const isSprawling = ({ spreadCm, height }: Pick<Build, 'spreadCm' | 'height'>): boolean =>
  spreadCm >= 90 && height.cm <= 60;

export function wayToShare(host: Build, guest: Build, layout: Layout): Way {
  if (layout === 'broadcast') return 'under';
  if (canCarry(host) && isClimber(guest)) return 'climbs';
  if (host.height.cm >= TALL_CM && isSprawling(guest)) return 'covers';
  return 'between';
}
