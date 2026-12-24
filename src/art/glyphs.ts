/**
 * The plant glyphs, one file per archetype in `glyphs/`, found by name so that adding one never
 * edits a shared list. A test checks that every `GlyphKey` in the data model has a file.
 */
import type { GlyphKey } from '@/domain/types';
import type { Art } from './core/art';
import type { Glyph, HarvestStyle, Stage, Weight } from './core/glyph';

const modules = import.meta.glob<{ glyph: Glyph }>(['./glyphs/*.ts', '!./glyphs/*.test.ts'], {
  eager: true,
});

export const glyphs: ReadonlyMap<GlyphKey, Glyph> = new Map(
  Object.values(modules).map((module) => [module.glyph.key, module.glyph]),
);

/** The glyph for a key. Every key in the data model has one; an unknown key is a bug. */
export function glyphFor(key: GlyphKey): Glyph {
  const glyph = glyphs.get(key);
  if (!glyph) throw new Error(`No glyph drawn for "${key}"`);
  return glyph;
}

/**
 * The stage to draw a crop at, from the one that the schedule's `growthOn` gives. That is 4 for as
 * long as the crop is being picked, and most plants then look like their fifth stage. The others
 * are drawn as they look when they are picked: a lettuce before it has bolted, asparagus as spears,
 * and chard without the root of the beetroot that it shares a glyph with.
 */
export function stageToDraw(
  crop: { glyph: GlyphKey; harvest: { style: HarvestStyle } },
  stage: Stage,
): Stage {
  if (stage < 4) return stage;
  const { picked = 4 } = glyphFor(crop.glyph);
  return typeof picked === 'number' ? picked : (picked[crop.harvest.style] ?? 4);
}

/**
 * Draws a plant from above.
 * @param key the crop's `glyph`
 * @param stage 0 seed, 1 seedling, 2 young, 3 mature, 4 ready or over (see `stageToDraw`)
 * @param sizeCm the plant's full spread
 * @param seed the planting's `seed`, plus anything that should make this plant differ
 * @param accent the crop's `colour`
 * @param weight how boldly to draw; left out, it follows `sizeCm`
 */
export function drawGlyph(
  key: GlyphKey,
  stage: Stage,
  sizeCm: number,
  seed: number,
  accent?: string,
  weight?: Weight,
): Art {
  return glyphFor(key).draw(stage, sizeCm, seed, accent, weight);
}
