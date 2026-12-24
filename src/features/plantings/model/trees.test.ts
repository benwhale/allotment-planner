import { describe, expect, it } from 'vitest';
import { apple, leek } from '@/domain/schedule/test-crops';
import { aHarvest, aTree } from '@/domain/tasks/test-plot';
import type { Harvest, Tree } from '@/domain/types';
import { aBed, aGrown } from './test-grown';
import { standingIn } from './trees';
import { peekWords, treeWords } from './words';

const today = '2026-12-24';
const inBed = { x: 100, y: 100 };
const standing = (trees: Tree[], harvests: Harvest[] = [], on = today) =>
  standingIn(aBed, {
    trees,
    harvests,
    cropOf: (id) => (id === apple.id ? apple : undefined),
    today: on,
  });
const saysOf = (tree: Tree, harvests: Harvest[] = [], on = today) =>
  standing([tree], harvests, on).map((t) => treeWords(t, on));

describe('the trees of a bed', () => {
  it('are those with their trunk in it', () => {
    const trees = [aTree('in', inBed), aTree('beside it', { x: 30, y: 100 })];
    expect(standing(trees).map((t) => t.tree.id)).toEqual(['in']);
  });

  it('say when they are picked', () => {
    const tree = aTree('t', inBed);
    expect(saysOf(tree)).toEqual(['Start picking from about early Sep.']);
    const inAutumn = '2027-09-20';
    expect(saysOf(tree, [], inAutumn)).toEqual(['In season, until about mid Oct.']);
    // Once the last of them are in, it is about next year's.
    const last = aHarvest({ treeId: 't', date: '2027-09-19', final: true });
    expect(saysOf(tree, [last], inAutumn)).toEqual(['Start picking from about early Sep 2028.']);
    const young = aTree('t', { ...inBed, plantedYear: 2026 });
    expect(saysOf(young)).toEqual(['Start picking from about early Sep 2028.']);
  });

  it('are among what grows there', () => {
    const trees = [aTree('one', inBed), aTree('two', inBed)];
    expect(peekWords({ now: [], next: [] }, standing(trees))).toBe('Growing apples.');
    const leeks = aGrown('2027-07-01', leek, { actual: { plantOut: '2027-06-02' } });
    expect(peekWords({ now: [leeks], next: [] }, standing(trees))).toBe(
      'Growing leeks and apples.',
    );
  });

  it('go by their own name when they bear nothing', () => {
    const { cropId: _, ...oak } = aTree('t', { ...inBed, name: 'Old oak' });
    expect(saysOf(oak)).toEqual(['']);
    expect(peekWords({ now: [], next: [] }, standing([oak]))).toBe('Growing Old oak.');
  });
});
