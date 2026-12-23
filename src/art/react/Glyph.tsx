import { useMemo } from 'react';
import type { GlyphKey } from '@/domain/types';
import { type Stage, type Weight, weightForPixels } from '../core/glyph';
import { drawGlyph, glyphFor } from '../glyphs';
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
  /** Spoken name. Without one the picture is hidden from screen readers as decoration. */
  label?: string;
  className?: string;
}

/** A plant glyph as a picture on its own: for lists, chips and the crop pages. */
export function Glyph({
  glyph,
  stage = 3,
  size,
  accent,
  seed = 1,
  weight = weightForPixels(size),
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
  /** The plant's full spread. Place the `<use>` this wide and high, centred on the plant. */
  sizeCm: number;
  seed: number;
  accent?: string;
  weight?: Weight;
}

/**
 * A glyph as a `<symbol>` for the map's `<defs>`. Place it with
 * `<use href={`#${id}`} x={cx - sizeCm / 2} y={cy - sizeCm / 2} width={sizeCm} height={sizeCm} />`.
 * The symbol lets its shadow fall outside the box. Do not rotate the `<use>`: the shadow and the
 * lit side would turn with it. Use `GlyphSymbols` to make neighbours differ instead.
 *
 * The colours come from `<ArtStyle />`, which the page must render once outside the `<svg>`.
 */
export function GlyphSymbol({ id, glyph, stage, sizeCm, seed, accent, weight }: GlyphSymbolProps) {
  const art = useMemo(
    () => drawGlyph(glyph, stage, sizeCm, seed, accent, weight),
    [glyph, stage, sizeCm, seed, accent, weight],
  );
  return (
    <symbol id={id} viewBox={art.box.join(' ')} overflow="visible">
      <ArtLayers art={art} />
    </symbol>
  );
}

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

/**
 * The symbols for one planting: a few drawings that differ in their turn and their details, so
 * that a row looks grown and not stamped. Point each plant at
 * `#${variantId(id, glyphVariant(item.turnDeg))}`.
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
