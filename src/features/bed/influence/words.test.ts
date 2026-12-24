import { expect, it } from 'vitest';
import { hedgeRoots, treeRoots } from '@/domain/influences/roots';
import type { Area, Tree } from '@/domain/types';
import { aboutShare, drinksFrom, reachWords } from './words';

it('names the beds a tree drinks from, most affected first, and counts the rest', () => {
  expect(drinksFrom([])).toBe('Takes next to no water from your beds.');
  expect(drinksFrom(['Fruit bed'])).toBe('Drinks from Fruit bed.');
  expect(drinksFrom(['Fruit bed', 'Bed 1', 'Bed 2'])).toBe(
    'Drinks from Fruit bed, Bed 1 and Bed 2.',
  );
  expect(drinksFrom(['Fruit bed', 'Bed 1', 'Bed 2', 'Bed 4'])).toBe(
    'Drinks from Fruit bed, Bed 1 and 2 more beds.',
  );
});

it('says a share to the nearest 5, and never none', () => {
  expect([13.4, 12.4, 3, 2.4, 1].map(aboutShare)).toEqual([
    'about 15%',
    'about 10%',
    'about 5%',
    'less than 5%',
    'less than 5%',
  ]);
});

it('says how far the roots go, in the unit the user has chosen', () => {
  const tree = treeRoots({ x: 0, y: 0, canopyRadiusCm: 200, heightCm: 350 } as Tree);
  expect(reachWords(tree, 'm')).toBe('The roots reach about 5 m from the trunk.');
  expect(reachWords(tree, 'cm')).toBe('The roots reach about 500 cm from the trunk.');
  const shape = { type: 'rect', x: 0, y: 0, w: 40, h: 850 } as const;
  const hedge = hedgeRoots({ shape, heightCm: 200 } as Area);
  expect(reachWords(hedge, 'm')).toBe('The roots reach about 4 m from the hedge on each side.');
});
