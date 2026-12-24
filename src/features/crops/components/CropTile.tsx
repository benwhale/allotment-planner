import { Glyph, stageToDraw } from '@/art';
import type { Crop } from '@/domain/types';

/** A crop's own drawing on its square of soil, as it looks when it is ready to pick. */
export function CropTile({ crop, size = 48 }: { crop: Crop; size?: number }) {
  return <Glyph glyph={crop.glyph} accent={crop.colour} stage={stageToDraw(crop, 4)} size={size} />;
}
