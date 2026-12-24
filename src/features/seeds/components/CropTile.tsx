import { Glyph, stageToDraw } from '@/art';
import type { Crop } from '@/domain/types';

/** A crop as it looks when it is ready to pick, on its square of soil. */
export function CropTile({ crop }: { crop: Crop }) {
  return <Glyph glyph={crop.glyph} accent={crop.colour} stage={stageToDraw(crop, 4)} size={48} />;
}
