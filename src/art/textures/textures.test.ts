import { describe, expect, it } from 'vitest';
import { SurfaceSchema } from '../../domain/types';
import { commandCount } from '../core/art';
import { contrast } from '../core/contrast';
import { isPaint, paintHex, STROKE, THEMES } from '../style';
import {
  bedGround,
  coverTexture,
  hedgeGround,
  pondGround,
  surfaceGround,
  TEXTURE_KEYS,
  textures,
} from './index';
import { defineTexture, Tile } from './tile';

describe('textures', () => {
  it.each(TEXTURE_KEYS)('%s is a few flat marks from the shared style', (key) => {
    const { art, base, sizeCm } = textures[key];
    expect(isPaint(base)).toBe(true);
    expect(art.box).toEqual([0, 0, sizeCm, sizeCm]);
    expect(art.layers.length).toBeGreaterThan(0);
    expect(art.layers.length).toBeLessThanOrEqual(3);
    expect(commandCount(art)).toBeLessThan(260);
    for (const layer of art.layers) {
      // Print: every mark is a stroke in one opaque ink, and none is the colour beneath it.
      expect(layer.alpha).toBeUndefined();
      expect(layer.fill).toBeUndefined();
      expect(layer.stroke).not.toBe(base);
      expect(isPaint(layer.stroke ?? '')).toBe(true);
      expect(Object.values(STROKE)).toContain(layer.width);
      expect(layer.d).not.toMatch(/NaN|Infinity/);
    }
  });

  it('draws the same tile every time', () => {
    const again = defineTexture({ ...textures.grass, paint: (t) => t.dots('leaf', 'fine', 4) });
    const twin = defineTexture({ ...textures.grass, paint: (t) => t.dots('leaf', 'fine', 4) });
    expect(again.art).toEqual(twin.art);
    expect(again.art).toBe(again.art);
  });

  it('carries a mark that crosses an edge on at the far side', () => {
    const tile = new Tile(100, 'test');
    const drawn: [number, number][] = [];
    tile.wrapped(98, 50, 5, (x, y) => drawn.push([x, y]));
    expect(drawn).toEqual([
      [98, 50],
      [-2, 50],
    ]);
    drawn.length = 0;
    tile.wrapped(50, 50, 5, (x, y) => drawn.push([x, y]));
    expect(drawn).toEqual([[50, 50]]);
  });

  it('rules lines that meet themselves at the edges of the tile', () => {
    const lines = (slant: 0 | 45) =>
      new Tile(96, 'test').ruled('plate', 'hair', 12, slant).layers[0]?.d.split('M').length;
    expect(lines(0)).toBe(8 + 1);
    // Diagonals are spaced so that a whole number of them crosses each edge.
    expect(lines(45)).toBe(6 * 2 + 1);
  });
});

describe('the ground of a bed', () => {
  it('tells water by tone alone, so that a dark bed is always a wet one', () => {
    expect(bedGround({ moisture: 'wet', manured: true }).base).toBe('soilWet');
    expect(bedGround({ moisture: 'fine', manured: true, mulch: 'straw' }).base).toBe('soil');
    expect(bedGround({ moisture: 'soon' }).base).toBe('soil');
    expect(bedGround({ moisture: 'today', mulch: 'membrane' }).base).toBe('soilDry');
    expect(bedGround({}).base).toBe('soil');
  });

  it('tells condition by marks: a mulch, or else manure, or else the soil itself', () => {
    expect(bedGround({ moisture: 'wet' }).marks).toEqual(['soilWet']);
    expect(bedGround({ moisture: 'today' }).marks).toEqual(['soilDry']);
    expect(bedGround({ moisture: 'today', manured: true }).marks).toEqual(['manured']);
    expect(bedGround({ manured: true, mulch: 'woodchip' }).marks).toEqual(['mulchWoodchip']);
    expect(bedGround({ mulch: 'none' }).marks).toEqual(['soil']);
    expect(bedGround({ mulch: 'compost', weedy: true }).marks).toEqual(['mulchCompost', 'weedy']);
  });

  it('shows every dressing on every soil: one of its inks is 1.9 to 1 or more', () => {
    const dressings = [
      'manured',
      'weedy',
      'mulchCompost',
      'mulchStraw',
      'mulchWoodchip',
      'membrane',
    ];
    for (const key of dressings as (typeof TEXTURE_KEYS)[number][]) {
      for (const theme of THEMES) {
        for (const soil of ['soilWet', 'soil', 'soilDry'] as const) {
          const best = Math.max(
            ...textures[key].art.layers.map((l) =>
              contrast(paintHex(l.stroke ?? 'soil', theme), paintHex(soil, theme)),
            ),
          );
          expect([key, theme, soil, best >= 1.9]).toEqual([key, theme, soil, true]);
        }
      }
    }
  });

  it('gives every surface, a hedge and a pond their own colour and marks', () => {
    for (const surface of SurfaceSchema.options) {
      expect(surfaceGround(surface)).toEqual({ base: surface, marks: [surface] });
    }
    expect(hedgeGround.base).toBe('hedge');
    expect(pondGround.marks).toEqual(['water']);
  });

  it('hatches a cover in the plate colour, one hatch for each kind', () => {
    expect(coverTexture('open')).toBeUndefined();
    expect(coverTexture('fleece')).toBe('fleece');
    expect(coverTexture('mesh')).toBe('mesh');
    for (const cover of ['cloche', 'coldframe', 'polytunnel', 'greenhouse'] as const) {
      expect(coverTexture(cover)).toBe('glass');
    }
    for (const key of ['fleece', 'mesh', 'glass'] as const) {
      expect(textures[key].art.layers.map((l) => l.stroke)).toEqual(
        textures[key].art.layers.map(() => 'plate'),
      );
    }
  });
});
