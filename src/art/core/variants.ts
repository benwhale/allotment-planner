/**
 * A planting is drawn from a few shared symbols, not one drawing for each plant. These say which
 * symbol a plant uses and what the symbols are called. They are plain functions, so the SVG map, a
 * canvas renderer and the tests all share them.
 */

/** How many different drawings of one planting the map shares out among its plants. */
export const GLYPH_VARIANTS = 4;

/** The seed of one variant of a planting's glyph. */
export function variantSeed(seed: number, variant: number): number {
  return seed + variant * 7919;
}

/**
 * Which variant a plant uses, from the turn the map gives it (`PlantsNode.items[].turnDeg`). Each
 * variant is already turned its own way with the light kept right, so the `<use>` is not rotated.
 */
export function glyphVariant(turnDeg: number, variants = GLYPH_VARIANTS): number {
  const turn = ((turnDeg % 360) + 360) % 360;
  return Math.min(Math.floor((turn / 360) * variants), variants - 1);
}

/** The id of one variant made by `GlyphSymbols`. */
export function variantId(id: string, variant: number): string {
  return `${id}-${variant}`;
}

/** The id of the symbol that holds a glyph's ground marks: its shadow, and its mound if any. */
export function groundId(id: string): string {
  return `${id}-ground`;
}
