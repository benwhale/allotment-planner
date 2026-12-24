import { describe, expect, it } from 'vitest';
import { commandCount } from '../core/art';
import { contrast } from '../core/contrast';
import { isPaint, mix, paintHex, THEMES } from '../style';
import { CANOPY_STATES, canopyName, canopyStateOn, drawCanopy } from './canopy';

describe('tree canopies', () => {
  it('draws five different states, each small and from the shared style', () => {
    const drawn = CANOPY_STATES.map((state) => drawCanopy(state, 3));
    expect(new Set(drawn.map((art) => JSON.stringify(art.layers))).size).toBe(5);
    for (const art of drawn) {
      expect(art.box).toEqual([-50, -50, 100, 100]);
      // A plot has a handful of trees, so a canopy may be heavier than a plant. A bare one is all
      // twigs, and heavier still.
      expect(commandCount(art)).toBeLessThan(art.layers[0]?.stroke === 'woodDeep' ? 260 : 60);
      for (const layer of art.layers) {
        expect(isPaint(layer.fill ?? layer.stroke ?? '')).toBe(true);
        // A canopy on the map casts no shadow.
        expect(layer.fill).not.toBe('shadow');
        expect(layer.alpha).toBeUndefined();
      }
    }
  });

  it('keeps the shape of a tree from one season to the next, and differs between trees', () => {
    const outline = (state: 'leaf' | 'fruit' | 'autumn' | 'blossom', seed: number) =>
      drawCanopy(state, seed).layers[0]?.d;
    expect(outline('leaf', 3)).toBe(outline('fruit', 3));
    expect(outline('leaf', 3)).toBe(outline('autumn', 3));
    expect(outline('leaf', 3)).toBe(outline('blossom', 3));
    expect(outline('leaf', 3)).not.toBe(outline('leaf', 4));
    expect(drawCanopy('bare', 3)).toEqual(drawCanopy('bare', 3));
  });

  it('puts the fruit in the colour of the crop, ringed so that a green apple shows', () => {
    const art = drawCanopy('fruit', 3, '#7ab648');
    expect(art.accent).toBe('#7ab648');
    expect(art.layers.slice(-2).map((l) => l.stroke)).toEqual(['cream', 'accent']);
    expect(drawCanopy('leaf', 3).layers.some((l) => l.stroke === 'accent')).toBe(false);
  });

  it('draws bare boughs in a dark ink and a pale one, so that one shows on any ground', () => {
    const inks = drawCanopy('bare', 3).layers.map((l) => [l.stroke, l.width]);
    expect(inks).toEqual([
      ['woodDeep', 4],
      ['woodDeep', 2.5],
      ['woodLight', 1.5],
    ]);
    // At 70%, as the map draws a canopy, the better of the two is 1.5 to 1 or more.
    for (const theme of THEMES) {
      for (const ground of ['soilWet', 'soil', 'soilDry', 'grass'] as const) {
        const under = paintHex(ground, theme);
        const best = Math.max(
          ...(['woodDeep', 'woodLight'] as const).map((ink) =>
            contrast(mix(under, paintHex(ink, theme), 0.7), under),
          ),
        );
        expect([theme, ground, best >= 1.5]).toEqual([theme, ground, true]);
      }
    }
  });

  it('knows about when a fruit tree is in each state', () => {
    expect(canopyStateOn('2027-01-15')).toBe('bare');
    expect(canopyStateOn('2027-04-20')).toBe('blossom');
    expect(canopyStateOn('2027-06-30')).toBe('leaf');
    expect(canopyStateOn('2027-09-01')).toBe('fruit');
    expect(canopyStateOn('2027-11-01')).toBe('autumn');
    expect(canopyStateOn('2027-12-24')).toBe('bare');
    expect(canopyStateOn('2027-01-15', { evergreen: true })).toBe('leaf');
    // A tree that bears nothing has no blossom and no fruit, but still turns and drops its leaves.
    const plain = (date: string) => canopyStateOn(date, { bears: false });
    expect(['2027-01-15', '2027-04-20', '2027-09-01', '2027-11-01'].map(plain)).toEqual([
      'bare',
      'leaf',
      'leaf',
      'autumn',
    ]);
    expect(CANOPY_STATES.map(canopyName)).toContain('In blossom');
  });
});
