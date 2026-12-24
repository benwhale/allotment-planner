import { useMemo } from 'react';
import type { GlyphKey } from '@/domain/types';
import { splitArt } from '../core/art';
import { type Stage, type Weight, weightForPixels } from '../core/glyph';
import { GLYPH_VARIANTS, groundId, variantId, variantSeed } from '../core/variants';
import { drawGlyph, glyphFor } from '../glyphs';
import { SOIL_TILE } from '../style';
import { ArtLayers, ArtStyle } from './ArtLayers';

export interface GlyphProps {
  glyph: GlyphKey;
  /** Growth stage, 0 to 4. A mature plant by default. */
  stage?: Stage;
  /** Width and height on screen, in CSS pixels. */
  size: number;
  /** The crop's colour. */
  accent?: string;
  seed?: number;
  /** How boldly to draw. By default it follows `size`: simple when small, detailed when large. */
  weight?: Weight;
  /**
   * What the plant stands on. The drawings are made to be seen on soil: a pale leaf vanishes on
   * white, and a shadow there is a grey smudge. So by default the picture brings its own square of
   * soil, which also trims the shadow. Say `none` where there is soil behind it already.
   */
  ground?: 'soil' | 'none';
  /** Spoken name. Without one the picture is hidden from screen readers as decoration. */
  label?: string;
  className?: string;
}

const BARE = { overflow: 'visible' } as const;

/** A plant glyph as a picture on its own: the crop tile, for lists and crop pages. */
export function Glyph({
  glyph,
  stage = 3,
  size,
  accent,
  seed = 1,
  weight = weightForPixels(size),
  ground = 'soil',
  label,
  className,
}: GlyphProps) {
  const art = useMemo(
    () => drawGlyph(glyph, stage, glyphFor(glyph).typicalCm, seed, accent, weight),
    [glyph, stage, seed, accent, weight],
  );
  return (
    <>
      <ArtStyle />
      <svg
        viewBox="-56 -56 112 112"
        width={size}
        height={size}
        className={className}
        style={ground === 'soil' ? SOIL_TILE : BARE}
        data-ground={ground}
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
      >
        <ArtLayers art={art} />
      </svg>
    </>
  );
}

export interface GlyphSymbolProps {
  /** The id that `<use href="#…">` will point at. */
  id: string;
  glyph: GlyphKey;
  stage: Stage;
  /**
   * How wide the plant is when it is grown, the same at every stage: the stage does the growing.
   * Not `PlantLook.plantCm`, which is its width on the day. Place each `<use>` this wide and high,
   * centred on the plant.
   */
  sizeCm: number;
  seed: number;
  accent?: string;
  weight?: Weight;
}

/**
 * A glyph as two `<symbol>`s for the map's `<defs>`: `id` is the plant, and `groundId(id)` is
 * what lies on the soil under it. Place both the same way,
 * `<use href={`#${id}`} x={cx - sizeCm / 2} y={cy - sizeCm / 2} width={sizeCm} height={sizeCm} />`,
 * with the ground of every plant in the planting before any of the plants. Plants often stand
 * closer than they spread, and this keeps one plant's shadow or mound off the next one's leaves.
 *
 * The symbols let a shadow fall outside the box. Do not rotate a `<use>`: the shadow and the lit
 * side would turn with it. Use `GlyphSymbols` to make neighbours differ instead.
 *
 * The colours come from `<ArtStyle />`, which the page must render once outside the `<svg>`.
 */
export function GlyphSymbol({ id, glyph, stage, sizeCm, seed, accent, weight }: GlyphSymbolProps) {
  const { ground, standing } = useMemo(
    () => splitArt(drawGlyph(glyph, stage, sizeCm, seed, accent, weight)),
    [glyph, stage, sizeCm, seed, accent, weight],
  );
  const viewBox = standing.box.join(' ');
  return (
    <>
      <symbol id={groundId(id)} viewBox={viewBox} overflow="visible">
        <ArtLayers art={ground} />
      </symbol>
      <symbol id={id} viewBox={viewBox} overflow="visible">
        <ArtLayers art={standing} />
      </symbol>
    </>
  );
}

/**
 * The symbols for one planting: a few drawings that differ in their turn and their details, so
 * that a row looks grown and not stamped. Each plant uses the variant
 * `variantId(id, glyphVariant(item.turnDeg))`: first its ground symbol, `groundId(…)`, for every
 * plant, then the plant symbol itself for every plant.
 */
export function GlyphSymbols({
  id,
  seed,
  variants = GLYPH_VARIANTS,
  ...rest
}: GlyphSymbolProps & { variants?: number }) {
  return (
    <>
      {Array.from({ length: variants }, (_, variant) => (
        <GlyphSymbol
          // biome-ignore lint/suspicious/noArrayIndexKey: variants are numbered
          key={variant}
          id={variantId(id, variant)}
          seed={variantSeed(seed, variant)}
          {...rest}
        />
      ))}
    </>
  );
}
