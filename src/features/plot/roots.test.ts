import { describe, expect, it } from 'vitest';
import type { Shape } from '@/domain/types';
import { areaOf, bedOf, layoutWith, treeOf } from '@/map/dev/fixtures';
import { namesOf, shareWords } from './Roots';
import { drinkersAt } from './roots';

const at = (x: number): Shape => ({ type: 'rect', x, y: 0, w: 120, h: 300 });
/** An apple tree over the first bed, with roots into the second and none in the third. */
const layout = {
  ...layoutWith(),
  beds: [
    bedOf({ id: 'under', name: 'Bed 1', shape: at(0) }),
    bedOf({ id: 'near', name: 'Bed 2', shape: at(300) }),
    bedOf({ id: 'far', name: 'Bed 3', shape: at(1000) }),
  ],
  trees: [treeOf({ id: 'apple', cropId: 'apple', x: 60, y: 150, canopyRadiusCm: 200 })],
  areas: [
    areaOf({
      id: 'hedge',
      name: 'Hedge',
      kind: 'hedge',
      heightCm: 180,
      shape: { type: 'rect', x: 440, y: 0, w: 60, h: 300 },
    }),
    areaOf({ id: 'path', name: 'Path', kind: 'path' }),
  ],
};
const drinkers = (kind: 'bed' | 'tree' | 'area', id: string) =>
  drinkersAt({ kind, id }, layout.beds, layout).map(({ zone, bed }) => `${zone.id} ${bed.id}`);

describe('drinkersAt', () => {
  it('tells the beds that a tree or hedge drinks from, the most affected first', () => {
    expect(drinkers('tree', 'apple')).toEqual(['apple under', 'apple near']);
    expect(drinkers('area', 'hedge')).toEqual(['hedge near']);
    expect(drinkers('area', 'path')).toEqual([]);
  });

  it('tells what drinks from a bed', () => {
    expect(new Set(drinkers('bed', 'near'))).toEqual(new Set(['apple near', 'hedge near']));
    expect(drinkers('bed', 'far')).toEqual([]);
  });
});

describe('shareWords', () => {
  it('rounds an estimate, and never to nothing', () => {
    expect([11.8, 7.5, 3, 2.4, 0.2].map(shareWords)).toEqual([
      'About 10% of the water',
      'About 10% of the water',
      'About 5% of the water',
      'Less than 5% of the water',
      'Less than 5% of the water',
    ]);
  });
});

describe('namesOf', () => {
  it('stays on one line, however many there are', () => {
    expect(namesOf(['Apple tree'])).toBe('Apple tree');
    expect(namesOf(['Apple tree', 'Plum tree'])).toBe('Apple tree and Plum tree');
    expect(namesOf(['Apple tree', 'Plum tree', 'Hedge'])).toBe('Apple tree and 2 more');
  });
});
