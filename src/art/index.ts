/**
 * The art library: every picture of a plant or a thing on the plot (docs/02-design.md §5.2).
 * See README.md in this folder for how to use it.
 */

export type { Art, Layer } from './core/art';
export { commandCount } from './core/art';
export { type ArtContext, paintArt } from './core/canvas';
export type { Glyph as GlyphInfo, Stage, Weight } from './core/glyph';
export { COMMAND_BUDGET, STAGES, weightForPixels, weightOf } from './core/glyph';
export { artDataUrl, artDocument, artMarkup, pathAttrs } from './core/svg';
export { drawGlyph, glyphFor, glyphs } from './glyphs';
export { ArtLayers, ArtStyle } from './react/ArtLayers';
export {
  GLYPH_VARIANTS,
  Glyph,
  type GlyphProps,
  GlyphSymbol,
  type GlyphSymbolProps,
  GlyphSymbols,
  glyphVariant,
  variantId,
  variantSeed,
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
  STROKE,
  SUN,
  shadowReach,
  type Theme,
} from './style';
