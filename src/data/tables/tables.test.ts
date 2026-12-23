import { describe, expect, it } from 'vitest';
import { SoilTypeSchema } from '../../domain/types';
import { kcFallback } from './kc-fallback';
import { areaShade, structureShade } from './shade';
import { soils } from './soil';
import { fruitTree, hedgeDefaults, rootstocks, treeDefaults } from './trees';

describe('soil table', () => {
  it('covers every soil type with a sensible capacity', () => {
    for (const type of SoilTypeSchema.options) {
      expect(soils[type].awcMmPerM).toBeGreaterThanOrEqual(80);
      expect(soils[type].awcMmPerM).toBeLessThanOrEqual(200);
    }
  });
});

describe('tree table', () => {
  it('finds a rootstock however it is typed', () => {
    expect(treeDefaults({ rootstock: ' mm106 ', evergreen: false })).toEqual(rootstocks.MM106);
  });

  it('falls back to a general fruit tree', () => {
    expect(treeDefaults({ evergreen: false })).toEqual(fruitTree);
    expect(treeDefaults({ rootstock: 'constructor', evergreen: false })).toEqual(fruitTree);
  });

  it('prefers what the user set', () => {
    const t = treeDefaults({ rootstock: 'M9', rootFactor: 3, evergreen: true });
    expect(t).toMatchObject({ rootFactor: 3, leafSeason: ['01-01', '12-31'] });
  });

  it('gives evergreen hedges a wider root strip', () => {
    expect(hedgeDefaults({ evergreen: true }).rootStripFactor).toBeGreaterThan(
      hedgeDefaults({}).rootStripFactor,
    );
  });
});

describe('water needs for crops without figures', () => {
  // The spread of the vegetables in docs/research/03-weather-water-and-frost.md §2.5.
  it.each(Object.entries(kcFallback))('%s stays within the spread of its crops', (_, water) => {
    const [initial, mid, end] = water.kc;
    expect(initial).toBeGreaterThanOrEqual(0.4);
    expect(initial).toBeLessThanOrEqual(0.7);
    expect(mid).toBeGreaterThanOrEqual(0.95);
    expect(mid).toBeLessThanOrEqual(1.15);
    expect(end).toBeLessThanOrEqual(mid);
    expect(end).toBeGreaterThan(initial);
    expect(water.rootDepthCm).toBeGreaterThanOrEqual(30);
    expect(water.rootDepthCm).toBeLessThanOrEqual(60);
    expect(water.depletionP).toBeGreaterThanOrEqual(0.3);
    expect(water.depletionP).toBeLessThanOrEqual(0.5);
    const season = water.stageDays.reduce((a, b) => a + b, 0);
    expect(season).toBeGreaterThanOrEqual(75);
    expect(season).toBeLessThanOrEqual(210);
  });

  it('knows who minds a dry spell most', () => {
    const wait = (group: keyof typeof kcFallback) =>
      (kcFallback[group].rootDepthCm * kcFallback[group].depletionP) / kcFallback[group].kc[1];
    expect(wait('allium')).toBeLessThan(wait('brassica'));
    expect(wait('flexible')).toBeLessThan(wait('umbellifer'));
    expect(wait('solanaceae')).toBeLessThan(wait('cucurbit'));
  });
});

describe('shade table', () => {
  it('has walls, fences and hedges above head height, and glass that lets light through', () => {
    for (const tall of [structureShade.shed, areaShade.fence, areaShade.hedge]) {
      expect(tall?.heightCm).toBeGreaterThanOrEqual(170);
      expect(tall?.heightCm).toBeLessThanOrEqual(250);
      expect(tall?.opacity).toBeGreaterThan(0.9);
    }
    for (const kind of ['greenhouse', 'polytunnel', 'coldframe', 'fruitcage'] as const) {
      expect(structureShade[kind].opacity).toBeLessThan(0.3);
    }
  });

  it('has nothing standing where things are flat', () => {
    for (const kind of ['tap', 'gate', 'stump'] as const) {
      expect(structureShade[kind].heightCm).toBe(0);
    }
    expect(areaShade.path).toBeUndefined();
  });
});
