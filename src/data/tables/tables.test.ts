import { describe, expect, it } from 'vitest';
import { SoilTypeSchema } from '../../domain/types';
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
