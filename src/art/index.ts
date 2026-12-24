/**
 * The art library: every picture of a plant or a thing on the plot (docs/02-design.md §5.2).
 * See README.md in this folder for how to use it.
 */

export type { Art, Layer } from './core/art';
export { commandCount, splitArt } from './core/art';
export { type ArtContext, paintArt } from './core/canvas';
export type { Glyph as GlyphInfo, HarvestStyle, LastStage, Stage, Weight } from './core/glyph';
export { COMMAND_BUDGET, STAGES, stageName, weightForPixels, weightOf } from './core/glyph';
export { artDataUrl, artDocument, artMarkup, pathAttrs } from './core/svg';
export { GLYPH_VARIANTS, glyphVariant, groundId, variantId, variantSeed } from './core/variants';
export { drawGlyph, glyphFor, glyphs, stageToDraw } from './glyphs';
export { ArtLayers, ArtStyle } from './react/ArtLayers';
export {
  Glyph,
  type GlyphProps,
  GlyphSymbol,
  type GlyphSymbolProps,
  GlyphSymbols,
} from './react/Glyph';
export {
  ALPHA,
  ART,
  type ArtColour,
  artCss,
  DASH,
  type Paint,
  paintCss,
  paintHex,
  SOIL_TILE,
  STROKE,
  SUN,
  shadowReach,
  type Theme,
} from './style';
