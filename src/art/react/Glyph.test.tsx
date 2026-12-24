import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { weightForPixels } from '../core/glyph';
import { GLYPH_VARIANTS, glyphVariant, groundId, variantId, variantSeed } from '../core/variants';
import { drawGlyph } from '../glyphs';
import { ArtStyle } from './ArtLayers';
import { Glyph, GlyphSymbols } from './Glyph';

describe('<Glyph>', () => {
  it('draws the plant as an svg of the size asked for', () => {
    const { container } = render(<Glyph glyph="brassica" size={48} />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('width')).toBe('48');
    expect(svg?.getAttribute('height')).toBe('48');
    expect(svg?.querySelectorAll('path').length).toBe(
      drawGlyph('brassica', 3, 60, 1).layers.length,
    );
  });

  it('is decoration unless it is given a name', () => {
    const { container, rerender } = render(<Glyph glyph="leek" size={24} />);
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    rerender(<Glyph glyph="leek" size={24} label="Leek, mature" />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('role')).toBe('img');
    expect(svg?.getAttribute('aria-label')).toBe('Leek, mature');
    expect(svg?.hasAttribute('aria-hidden')).toBe(false);
  });

  it('draws simply when small and in detail when large', () => {
    expect(weightForPixels(16)).toBe('small');
    expect(weightForPixels(48)).toBe('medium');
    expect(weightForPixels(120)).toBe('large');
    const paths = (size: number) =>
      [...render(<Glyph glyph="beet" size={size} />).container.querySelectorAll('path')]
        .map((p) => p.getAttribute('d'))
        .join('|');
    expect(paths(16)).not.toBe(paths(120));
  });

  it('paints fruit and roots in the crop colour, which dims with the dark theme', () => {
    const { container } = render(<Glyph glyph="root" stage={4} size={32} accent="#e8792b" />);
    const fills = [...container.querySelectorAll('path')].map((p) => p.getAttribute('fill'));
    expect(fills).toContain('color-mix(in srgb, #101812 var(--art-dim, 0%), #e8792b)');
  });

  it('stands on a square of soil, which trims its shadow', () => {
    const { container } = render(<Glyph glyph="tree" size={44} />);
    const svg = container.querySelector('svg');
    expect(svg?.dataset.ground).toBe('soil');
    expect(svg?.style.background).toBe('var(--map-soil)');
    expect(svg?.style.overflow).toBe('hidden');
    // Square corners and no outline (docs/02-design.md §5.3).
    expect(svg?.style.borderRadius).toBe('');
    expect(svg?.style.border).toBe('');
  });

  it('leaves the tile out where there is soil behind it already', () => {
    const { container } = render(<Glyph glyph="tree" size={44} ground="none" />);
    const svg = container.querySelector('svg');
    expect(svg?.dataset.ground).toBe('none');
    expect(svg?.style.background).toBe('');
    // The shadow may fall outside the box, as it does on the map.
    expect(svg?.style.overflow).toBe('visible');
  });

  it('defines the palette once for the page, however many glyphs there are', () => {
    render(
      <>
        <Glyph glyph="leek" size={24} />
        <Glyph glyph="beet" size={24} />
        <ArtStyle />
      </>,
    );
    const sheets = [...document.querySelectorAll('style')].filter((s) =>
      s.textContent?.includes('--art-leaf:'),
    );
    expect(sheets).toHaveLength(1);
    expect(sheets[0]?.closest('svg')).toBeNull();
  });
});

describe('<GlyphSymbols>', () => {
  const symbolsOf = (glyph: 'salad' | 'potato', sizeCm: number) => {
    const { container } = render(
      <svg>
        <title>test</title>
        <defs>
          <GlyphSymbols
            id="p1"
            glyph={glyph}
            stage={3}
            sizeCm={sizeCm}
            seed={77}
            accent="var(--art-red)"
          />
        </defs>
      </svg>,
    );
    return [...container.querySelectorAll('symbol')];
  };
  const paths = (symbol: Element | undefined) =>
    [...(symbol?.querySelectorAll('path') ?? [])].map((p) => p.getAttribute('d'));

  it('makes a symbol for each variant, each one a different drawing to scale', () => {
    const symbols = symbolsOf('salad', 25);
    expect(symbols.map((s) => s.id)).toEqual([
      'p1-0-ground',
      'p1-0',
      'p1-1-ground',
      'p1-1',
      'p1-2-ground',
      'p1-2',
      'p1-3-ground',
      'p1-3',
    ]);
    for (const symbol of symbols) {
      expect(symbol.getAttribute('viewBox')).toBe('-50 -50 100 100');
      expect(symbol.getAttribute('overflow')).toBe('visible');
    }
    const plants = symbols.filter((s) => !s.id.endsWith('-ground'));
    expect(new Set(plants.map((s) => s.innerHTML)).size).toBe(GLYPH_VARIANTS);
  });

  it('keeps what lies on the ground apart from the plant, so that the map can lay it first', () => {
    // A potato stands on a ridge and casts a shadow: both go under every plant of the row.
    const symbols = symbolsOf('potato', 50);
    const art = drawGlyph('potato', 3, 50, variantSeed(77, 2), 'var(--art-red)');
    const ground = symbols.find((s) => s.id === groundId(variantId('p1', 2)));
    const plant = symbols.find((s) => s.id === variantId('p1', 2));
    expect(groundId('p1-2')).toBe('p1-2-ground');
    expect(art.groundLayers).toBe(2);
    expect(paths(ground)).toEqual(art.layers.slice(0, 2).map((l) => l.d));
    expect(paths(plant)).toEqual(art.layers.slice(2).map((l) => l.d));
    expect(ground?.querySelector('path')?.getAttribute('fill')).toBe('var(--art-earth)');
  });

  it('shares the variants out by the turn the map gives each plant', () => {
    expect(glyphVariant(0)).toBe(0);
    expect(glyphVariant(89)).toBe(0);
    expect(glyphVariant(90)).toBe(1);
    expect(glyphVariant(359)).toBe(3);
    expect(glyphVariant(360)).toBe(0);
    expect(glyphVariant(-1)).toBe(3);
    expect(glyphVariant(725.5)).toBe(0);
    expect(glyphVariant(200, 2)).toBe(1);
    const used = new Set(Array.from({ length: 360 }, (_, turn) => glyphVariant(turn)));
    expect([...used].sort()).toEqual([0, 1, 2, 3]);
    expect(variantId('p1', 3)).toBe('p1-3');
  });
});
