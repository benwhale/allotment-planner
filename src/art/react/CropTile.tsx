import type { Crop } from '@/domain/types';
import { stageToDraw } from '../glyphs';
import { Glyph } from './Glyph';

/** A crop's own drawing on its square of soil, as it looks when it is ready to pick. */
export function CropTile({ crop, size = 48 }: { crop: Crop; size?: number }) {
  return <Glyph glyph={crop.glyph} accent={crop.colour} stage={stageToDraw(crop, 4)} size={size} />;
}
