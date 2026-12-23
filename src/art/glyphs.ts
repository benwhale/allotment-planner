/**
 * The plant glyphs, one file per archetype in `glyphs/`, found by name so that adding one never
 * edits a shared list. A test checks that every `GlyphKey` in the data model has a file.
 */
import type { GlyphKey } from '@/domain/types';
import type { Art } from './core/art';
import type { Glyph, Stage, Weight } from './core/glyph';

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
 * Draws a plant from above.
 * @param key the crop's `glyph`
 * @param stage 0 seed, 1 seedling, 2 young, 3 mature, 4 fruiting or bolting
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
