/**
 * Where the plants of a sample bed stand, for the gallery and the browser tests. This is only a
 * stand-in for the spacing engine: rows of one crop at its usual distance apart.
 */
import type { Glyph } from '../core/glyph';
import { glyphVariant } from '../core/variants';

export interface BedPlan {
  /** The full spread of one plant, which is the size of each `<use>`. */
  size: number;
  widthCm: number;
  heightCm: number;
  /** Plant centres, row by row, each with the variant of the glyph it uses. */
  spots: { x: number; y: number; variant: number }[];
}

export function bedPlan(glyph: Pick<Glyph, 'typicalCm' | 'rowCm'>): BedPlan {
  const size = glyph.typicalCm;
  // A broadcast crop has no spacing: its patches are set close enough to join into one cover.
  const along = glyph.rowCm || size * 0.4;
  // Rows are a little closer than the plants are wide, as on a well-filled bed.
  const across = Math.max(along, size * 0.8);
  const rows = size <= 20 ? 3 : size <= 60 ? 2 : 1;
  // Three metres of bed, or enough for three of a large plant.
  const widthCm = Math.max(300, size * 3.2);
  const heightCm = across * (rows - 1) + size * 1.25;
  const count = Math.max(1, Math.floor((widthCm - size) / along) + 1);
  const left = (widthCm - (count - 1) * along) / 2;
  const top = (heightCm - (rows - 1) * across) / 2;
  const spots = Array.from({ length: rows * count }, (_, n) => ({
    x: left + (n % count) * along,
    y: top + Math.floor(n / count) * across,
    // The golden angle shares the variants out with no pattern to them.
    variant: glyphVariant(n * 137.5),
  }));
  return { size, widthCm, heightCm, spots };
}
