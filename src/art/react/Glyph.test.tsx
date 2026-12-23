import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { weightForPixels } from '../core/glyph';
import { drawGlyph } from '../glyphs';
import { ArtStyle } from './ArtLayers';
import { GLYPH_VARIANTS, Glyph, GlyphSymbols, glyphVariant, variantId, variantSeed } from './Glyph';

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

  it('paints fruit and roots in the crop colour', () => {
    const { container } = render(
      <Glyph glyph="root" stage={4} size={32} accent="var(--art-cream)" />,
    );
    const fills = [...container.querySelectorAll('path')].map((p) => p.getAttribute('fill'));
    expect(fills).toContain('var(--art-cream)');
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
  it('makes a symbol for each variant, each one a different drawing to scale', () => {
    const { container } = render(
      <svg>
        <title>test</title>
        <defs>
          <GlyphSymbols
            id="p1"
            glyph="salad"
            stage={3}
            sizeCm={25}
            seed={77}
            accent="var(--art-red)"
          />
        </defs>
      </svg>,
    );
    const symbols = [...container.querySelectorAll('symbol')];
    expect(symbols.map((s) => s.id)).toEqual(['p1-0', 'p1-1', 'p1-2', 'p1-3']);
    for (const symbol of symbols) {
      expect(symbol.getAttribute('viewBox')).toBe('-50 -50 100 100');
      expect(symbol.getAttribute('overflow')).toBe('visible');
    }
    const drawings = new Set(symbols.map((s) => s.innerHTML));
    expect(drawings.size).toBe(GLYPH_VARIANTS);
    expect(symbols[2]?.querySelector('path')?.getAttribute('d')).toBe(
      drawGlyph('salad', 3, 25, variantSeed(77, 2)).layers[0]?.d,
    );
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
