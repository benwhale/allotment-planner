import { describe, expect, it } from 'vitest';
import { ART, paintHex } from '../style';
import type { Art } from './art';
import { Canvas } from './art';
import { artDataUrl, artDocument, artMarkup, pathAttrs } from './svg';

function sample(accent?: string): Art {
  const canvas = new Canvas()
    .fill('shadow', (p) => p.circle(2, 3, 10), 'soft')
    .fill('leaf', (p) => p.spoon(0, 0, 0, 20, 6))
    .stroke('accent', 'mid', (p) => p.dot(0, 0))
    .dashed('leafBright', 'bold', 'pinnae', (p) => p.line(0, 0, 20, 0));
  return {
    box: [-50, -50, 100, 100],
    layers: canvas.layers,
    ...(accent === undefined ? {} : { accent }),
    accentFallback: 'orange',
  };
}

describe('Canvas', () => {
  it('keeps one layer for each thing painted, bottom first', () => {
    const { layers } = sample();
    expect(layers.map((l) => l.fill ?? l.stroke)).toEqual([
      'shadow',
      'leaf',
      'accent',
      'leafBright',
    ]);
    expect(layers[0]?.alpha).toBe(0.22);
    expect(layers[1]?.alpha).toBeUndefined();
    expect(layers[2]?.width).toBe(6);
    expect(layers[3]?.dash).toEqual([1.8, 2.6]);
  });

  it('leaves out a layer with nothing drawn in it', () => {
    const canvas = new Canvas().fill('leaf', () => {});
    expect(canvas.layers).toEqual([]);
  });
});

describe('SVG output', () => {
  it('draws a key line as wide on screen at every zoom, in the ink of the map', () => {
    const art: Art = {
      box: [0, 0, 10, 10],
      layers: new Canvas().key((p) => p.rect(0, 0, 10, 10)).layers,
      accentFallback: 'leaf',
    };
    const [line] = art.layers;
    expect(line).toMatchObject({ stroke: 'key', key: true });
    expect(line?.width).toBeUndefined();
    expect(pathAttrs(line as (typeof art.layers)[number], art)).toEqual({
      d: line?.d,
      fill: 'none',
      stroke: 'var(--map-key)',
      strokeWidth: 1.2,
      strokeLinejoin: 'miter',
      vectorEffect: 'non-scaling-stroke',
      className: 'art-key',
    });
    expect(artMarkup(art, 'sun')).toContain(
      'stroke="#000000" stroke-width="1.8" stroke-linejoin="miter" vector-effect="non-scaling-stroke"/>',
    );
    expect(artMarkup(art)).toContain('class="art-key"');
  });

  it('paints with custom properties, so that the page theme applies', () => {
    const [shadow, leaf, dot, dashes] = sample('#aa0000').layers.map((l) =>
      pathAttrs(l, sample('#aa0000')),
    );
    expect(shadow).toMatchObject({ fill: 'var(--art-shadow)', opacity: 0.22 });
    expect(leaf).toMatchObject({ fill: 'var(--art-leaf)' });
    expect(leaf?.opacity).toBeUndefined();
    expect(dot).toMatchObject({
      fill: 'none',
      stroke: 'color-mix(in srgb, #101812 var(--art-dim, 0%), #aa0000)',
      strokeWidth: 6,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    });
    // Dashes have square ends, so that a wide dashed stroke draws clean bars.
    expect(dashes).toMatchObject({ strokeDasharray: '1.8 2.6', strokeWidth: 9 });
    expect(dashes?.strokeLinecap).toBeUndefined();
  });

  it('gives the crop colour plainly for an image, dimmed in the dark theme', () => {
    const art = sample('#aa0000');
    const dot = art.layers.find((layer) => layer.stroke === 'accent');
    expect(dot && pathAttrs(dot, art, 'light').stroke).toBe('#aa0000');
    expect(dot && pathAttrs(dot, art, 'dark').stroke).toBe(paintHex('accent', 'dark', '#aa0000'));
    expect(dot && pathAttrs(dot, art, 'dark').stroke).not.toBe('#aa0000');
  });

  it('uses the fallback when the crop gives no colour', () => {
    const art = sample();
    const dot = art.layers.find((layer) => layer.stroke === 'accent');
    expect(dot && pathAttrs(dot, art).stroke).toBe('var(--art-orange)');
    expect(dot && pathAttrs(dot, art, 'light').stroke).toBe(ART.orange);
  });

  it('writes markup with one path for each layer and nothing else', () => {
    const markup = artMarkup(sample());
    expect(markup.match(/<path /g)).toHaveLength(4);
    expect(markup).not.toMatch(/filter|<g|<svg|style=/);
    expect(markup).toContain('stroke-linecap="round"');
    expect(markup).toContain('stroke-dasharray="1.8 2.6"');
  });

  it('writes a document with plain colours for use as an image', () => {
    const doc = artDocument(sample(), 'dark', { width: 32, height: 32 });
    expect(doc).toMatch(
      /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="32" height="32" viewBox="-50 -50 100 100">/,
    );
    expect(doc).not.toContain('var(');
    expect(artDataUrl(sample(), 'light')).toMatch(/^data:image\/svg\+xml,%3Csvg/);
  });
});
