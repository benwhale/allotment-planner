import { describe, expect, it } from 'vitest';
import { SoilTypeSchema } from '../../domain/types';
import { builtInCatalogue, builtInCrops } from '../crops';
import { criticalTime, drySpells, isHardy } from './dry-spells';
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
  it('are crops of the library, with the milestones that they are timed by', () => {
    for (const [id, { from, until }] of drySpells.critical) {
      const milestones = builtInCatalogue.crop(id)?.milestones?.map(({ key }) => key);
      expect(milestones, id).toEqual(
        expect.arrayContaining([from, until].filter((key) => key !== undefined)),
      );
    }
    for (const id of [...drySpells.hardy, ...drySpells.splits]) {
      expect(builtInCatalogue.crop(id), id).toBeDefined();
    }
  });

  it('do without for long when they need little water, but not roots that would split', () => {
    const hardy = builtInCrops.filter(isHardy).map(({ id }) => id);
    expect(hardy).toEqual(expect.arrayContaining(['onion', 'shallot', 'leek', 'pumpkin']));
    for (const id of ['carrot', 'beetroot', 'parsnip']) expect(hardy).not.toContain(id);
  });

  it('have a time that they cannot do without when they need a lot of water', () => {
    const thirsty = builtInCrops.filter(({ water }) => water.need === 'high');
    // The RHS has marrows “often yield reasonably with minimal watering”.
    expect(thirsty.filter((crop) => !criticalTime(crop)).map(({ id }) => id)).toEqual(['marrow']);
    expect(thirsty.filter(isHardy).map(({ id }) => id)).toEqual(['marrow']);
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
