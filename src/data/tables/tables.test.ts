import { describe, expect, it } from 'vitest';
import { type Crop, SoilTypeSchema } from '../../domain/types';
import { builtInCatalogue, builtInCrops } from '../crops';
import { criticalTime, drySpells, hardiness, settlingYears } from './dry-spells';
import { kcFallback } from './kc-fallback';
import { areaShade, crownBaseCm, structureShade } from './shade';
import { soils } from './soil';
import { fruitTree, rootstocks, rootstocksOf, treeDefaults } from './trees';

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
    for (const rootstock of ['MM106', ' mm 106 ', 'MM.106']) {
      expect(treeDefaults({ rootstock, evergreen: false })).toEqual(rootstocks.apple.MM106);
    }
    expect(treeDefaults({ rootstock: 'St. Julien A', evergreen: false })).toEqual(
      rootstocks.plum['St Julien A'],
    );
  });

  it('has the rootstocks of every fruit tree in the library, from small to large', () => {
    for (const { id } of builtInCrops.filter((crop) => crop.glyph === 'tree')) {
      const sizes = rootstocksOf(id).map(
        (rootstock) => treeDefaults({ rootstock, evergreen: false }).canopyRadiusCm,
      );
      expect(sizes.length, id).toBeGreaterThan(1);
      expect(sizes, id).toEqual([...sizes].sort((a, b) => a - b));
    }
    expect(rootstocksOf('carrot')).toEqual([]);
    expect(rootstocksOf('constructor')).toEqual([]);
    expect(rootstocksOf(undefined)).toEqual([]);
  });

  it('falls back to a general fruit tree', () => {
    expect(treeDefaults({ evergreen: false })).toEqual(fruitTree);
    expect(treeDefaults({ rootstock: 'constructor', evergreen: false })).toEqual(fruitTree);
  });

  it('prefers what the user set', () => {
    const t = treeDefaults({ rootstock: 'M9', rootFactor: 3, evergreen: true });
    expect(t).toMatchObject({ rootFactor: 3, leafSeason: ['01-01', '12-31'] });
  });
});

describe('crops in a dry spell', () => {
  const { critical, hardy, settling } = drySpells;

  it('are crops of the library, with the milestones that they are timed by', () => {
    const parts = [...hardy].flatMap(([id, { except }]) => (except ? [[id, except] as const] : []));
    for (const [id, { from, until }] of [...critical, ...parts]) {
      const milestones = builtInCatalogue.crop(id)?.milestones?.map(({ key }) => key);
      expect(milestones, id).toEqual(
        expect.arrayContaining([from, until].filter((key) => key !== undefined)),
      );
    }
    for (const id of [...hardy.keys(), ...settling.keys()]) {
      expect(builtInCatalogue.crop(id), id).toBeDefined();
    }
    for (const id of settling.keys()) {
      expect(builtInCatalogue.crop(id)?.lifecycle, id).toBe('perennial');
    }
  });

  it('are not hardy just because they need little water in all', () => {
    const soft = builtInCrops.filter(({ id, water }) => water.need === 'low' && !hardy.has(id));
    // Split roots, small tubers, and leaves that want water at every stage.
    expect(soft.map(({ id }) => id).sort()).toEqual([
      'jerusalem-artichoke',
      'lambs-lettuce',
      'parsnip',
      'spring-cabbage',
      'winter-purslane',
    ]);
  });

  it('have a time of their own when they need a lot of water', () => {
    const thirsty = builtInCrops.filter(({ water }) => water.need === 'high');
    // The RHS has marrows crop reasonably on little.
    expect(thirsty.filter(({ id }) => !critical.has(id)).map(({ id }) => id)).toEqual(['marrow']);
    expect(hardiness({ id: 'marrow' })).toBeDefined();
  });

  it('are thirsty or not when nothing else is known of them, as with one’s own', () => {
    const { water } = builtInCatalogue.crop('tomato') as Crop;
    const mine = (need: Crop['water']['need']) => ({ id: 'my-crop', water: { ...water, need } });
    expect(criticalTime(mine('high'))).toEqual({ stake: 'steady' });
    expect([mine('medium'), mine('low')].map(criticalTime)).toEqual([undefined, undefined]);
    expect(hardiness(mine('low'))).toBeUndefined();
    expect(criticalTime({ id: 'marrow', water: { ...water, need: 'high' } })).toBeUndefined();
  });

  it('settle in within a year, but for trees, bushes and asparagus', () => {
    expect(
      ['apple', 'gooseberry', 'asparagus', 'rhubarb'].map((id) => settlingYears({ id })),
    ).toEqual([3, 2, 2, 1]);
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

  it('starts a crown as high as on the trees that people plant', () => {
    // A bush has 75 cm of clear stem, whether it grows to 3 m or to 6.
    expect([180, 300, 450, 600].map(crownBaseCm)).toEqual([45, 75, 75, 75]);
  });
});
