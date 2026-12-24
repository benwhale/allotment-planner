import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { nextPlan, referenceFrost } from '@/domain/schedule';
import type { Crop, GrowItem, Planting, Tree } from '@/domain/types';
import { testBed } from '@/test/growing';
import { bedsWords, placedWords, planLookup } from './in-plan';

const frost = referenceFrost(2027);
const today = '2026-12-24';
const crop = (id: string) => builtInCatalogue.crop(id) as Crop;
const beds = [testBed('bed-1', { name: 'Bed 1' }), testBed('bed-2', { name: 'Bed 2' })];

let count = 0;
const meta = () => ({ id: `row-${++count}`, createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 });
const item = (over: Partial<GrowItem> = {}): GrowItem => ({
  ...meta(),
  plotId: 'plot',
  cropId: 'leek',
  seasonYear: 2027,
  ...over,
});
function planting(over: Partial<Planting> = {}): Planting {
  const { cropId = 'leek', seasonYear = 2027 } = over;
  const [method] = crop(cropId).methods;
  if (!method) throw new Error(cropId);
  return {
    ...meta(),
    plotId: 'plot',
    bedId: 'bed-1',
    cropId,
    methodId: method.id,
    layout: 'rows',
    seasonYear,
    plan: nextPlan({ crop: crop(cropId), method }, frost, `${seasonYear}-01-01`),
    actual: {},
    seed: 1,
    ...over,
  };
}
const lookup = (items: GrowItem[], plantings: Planting[], trees: Tree[] = []) =>
  planLookup({ items, plantings, beds, trees }, builtInCatalogue.crop, today);

describe('what the plan has of a crop', () => {
  it('is on the list until a planting names it, and then in its bed', () => {
    const [first, second] = [item(), item()];
    const inPlan = lookup([first, second], [planting({ growItemId: first.id })])('leek', 2027);
    expect(inPlan.items.map(({ id }) => id)).toEqual([second.id]);
    expect(inPlan.placed.map(({ bedName }) => bedName)).toEqual(['Bed 1']);
  });

  it('is for that season or a later one, and tells what the list has left from before', () => {
    const items = [item({ seasonYear: 2026 }), item({ seasonYear: 2028 })];
    const plantings = [planting({ seasonYear: 2026 }), planting({ seasonYear: 2028 })];
    const { items: listed, over, placed } = lookup(items, plantings)('leek', 2027);
    expect(listed.map(({ seasonYear }) => seasonYear)).toEqual([2028]);
    expect(over.map(({ seasonYear }) => seasonYear)).toEqual([2026]);
    expect(placed.map(({ row }) => row.seasonYear)).toEqual([2028]);
  });

  it('is there for as long as it stands, when it comes back every year', () => {
    const old = planting({ cropId: 'rhubarb', seasonYear: 2020, plan: {} });
    expect(lookup([], [old])('rhubarb', 2027).placed).toHaveLength(1);
    const gone = { ...old, actual: { clear: '2026-11-01' } };
    expect(lookup([], [gone])('rhubarb', 2027).placed).toHaveLength(0);
    expect(lookup([], [planting({ failed: true })])('leek', 2027).placed).toHaveLength(0);
  });

  it('is on the trees that bear it, in a bed or not', () => {
    const tree = (cropId: string, x: number): Tree => ({
      ...meta(),
      plotId: 'plot',
      name: `The ${cropId}`,
      cropId,
      x,
      y: 60,
      canopyRadiusCm: 150,
      heightCm: 300,
      evergreen: false,
    });
    const inPlan = lookup([], [], [tree('apple', 60), tree('apple', -90), tree('plum', 60)]);
    expect(inPlan('apple', 2027).trees).toMatchObject([
      { tree: { x: 60 }, bedName: 'Bed 1' },
      { tree: { x: -90 }, bedName: null },
    ]);
    expect(inPlan('pear', 2027).trees).toEqual([]);
  });

  it('is in no bed when that is gone', () => {
    const [placed] = lookup([], [planting({ bedId: null })])('leek', 2027).placed;
    expect(placed?.bedName).toBeNull();
  });
});

it('names one bed, and counts more', () => {
  const at = (bedName: string | null) => ({ bedName });
  expect(bedsWords([])).toBe('');
  expect(bedsWords([at(null)])).toBe('');
  expect(bedsWords([at('Bed 1'), at('Bed 1')])).toBe('Bed 1');
  expect(bedsWords([at('Bed 1'), at('Bed 2')])).toBe('2 beds');
});

it('says what is next for a plan, and that the rest is growing', () => {
  const ctx = { crop: crop('leek'), frost, today };
  expect(placedWords(planting(), ctx)).toMatch(/^Planned: sow in a seedbed \d+ .* Mar\.$/);
  expect(placedWords(planting({ actual: { sowDirect: '2026-04-02' } }), ctx)).toBe('Growing now.');
  expect(placedWords(planting({ seasonYear: 2025 }), ctx)).toBe('Planned, and never started.');
});
