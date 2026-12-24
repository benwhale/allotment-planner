import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { monthAhead, nextPlan, referenceFrost } from '@/domain/schedule';
import type { Crop, GrowItem, Planting } from '@/domain/types';
import { seasonList, seasonsOf } from './season-list';

const { crop, variety } = builtInCatalogue;
const lookup = { crop, variety, frost: referenceFrost(2027), today: '2026-12-24' };
const beds = [
  { id: 'bed-1', name: 'Bed 1' },
  { id: 'bed-2', name: 'Bed 2' },
];

const meta = (id: string) => ({ id, createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 });
const item = (id: string, over: Partial<GrowItem> = {}): GrowItem => ({
  ...meta(id),
  plotId: 'plot',
  cropId: id,
  seasonYear: 2027,
  ...over,
});
function planting(id: string, over: Partial<Planting> = {}): Planting {
  const { cropId = id, seasonYear = 2027 } = over;
  const grown = crop(cropId) as Crop;
  const [method] = grown.methods;
  if (!method) throw new Error(cropId);
  return {
    ...meta(id),
    plotId: 'plot',
    bedId: 'bed-1',
    cropId,
    methodId: method.id,
    layout: 'rows',
    seasonYear,
    plan: nextPlan({ crop: grown, method }, lookup.frost, `${seasonYear}-01-01`),
    actual: {},
    seed: 1,
    ...over,
  };
}
const listOf = (items: GrowItem[], plantings: Planting[], season = 2027) => {
  const { wishes, homeless, inBeds } = seasonList({ items, plantings, beds }, season, lookup);
  return {
    wishes: wishes.map((w) => w.item.id),
    homeless: homeless.map((p) => p.row.id),
    inBeds: inBeds.map((p) => p.row.id),
  };
};

describe("a season's list", () => {
  it('has what is for that season, the soonest first', () => {
    const items = [
      item('courgette'),
      item('leek'),
      item('carrot', { start: monthAhead(7, lookup.today) }),
      item('garlic', { seasonYear: 2028 }),
      item('nothing-of-the-kind'),
    ];
    expect(listOf(items, []).wishes).toEqual(['leek', 'courgette', 'carrot']);
    expect(listOf(items, [], 2028).wishes).toEqual(['garlic']);
  });

  it('has a crop once: with its bed when it has one, and as homeless when that is gone', () => {
    const items = [item('leek'), item('carrot')];
    const placed = planting('row', { cropId: 'leek', growItemId: 'leek' });
    expect(listOf(items, [placed])).toEqual({ wishes: ['carrot'], homeless: [], inBeds: ['row'] });
    const homeless = { ...placed, bedId: null };
    expect(listOf(items, [homeless])).toEqual({
      wishes: ['carrot'],
      homeless: ['row'],
      inBeds: [],
    });
  });

  it('puts what is still to do before what is growing, and leaves out what is over', () => {
    const plantings = [
      planting('growing', { cropId: 'garlic', actual: { plantOut: '2026-11-01' } }),
      planting('late', { cropId: 'courgette' }),
      planting('soon', { cropId: 'leek' }),
      planting('over', { cropId: 'leek', failed: true }),
    ];
    expect(listOf([], plantings).inBeds).toEqual(['soon', 'late', 'growing']);
  });

  it('has what comes back every year in each season that it stands', () => {
    const rhubarb = planting('rhubarb', { seasonYear: 2020, plan: {} });
    const asparagus = planting('asparagus', { seasonYear: 2027 });
    expect(listOf([], [rhubarb, asparagus], 2026).inBeds).toEqual(['rhubarb']);
    expect(listOf([], [rhubarb, asparagus], 2028).inBeds).toEqual(['asparagus', 'rhubarb']);
  });

  it('counts repeat sowings in the same bed', () => {
    const sowing = (id: string, successionIndex: number, bedId = 'bed-1') =>
      planting(id, { cropId: 'radish', successionGroupId: 'first', successionIndex, bedId });
    const plantings = [sowing('third', 2, 'bed-2'), sowing('second', 1), sowing('first', 0)];
    const { inBeds } = seasonList({ items: [], plantings, beds }, 2027, lookup);
    expect(inBeds.map(({ row, sowings }) => [row.id, sowings])).toEqual([
      ['first', 2],
      ['third', 1],
    ]);
  });

  it('says when a time does not suit a crop, has gone by, or is too late', () => {
    const cautionOf = (over: Partial<GrowItem>, today = lookup.today) => {
      const rows = { items: [item('leek', over)], plantings: [], beds };
      return seasonList(rows, over.seasonYear ?? 2027, { ...lookup, today }).wishes[0]?.caution;
    };
    expect(cautionOf({})).toBeNull();
    expect(cautionOf({ start: monthAhead(3, lookup.today) })).toBeNull();
    expect(cautionOf({ start: monthAhead(12, lookup.today) })?.title).toMatch(/^That is /);
    const march = monthAhead(3, lookup.today);
    expect(cautionOf({ start: march }, '2027-04-10')).toEqual({
      title: 'March has gone by',
      detail: 'This is the next chance.',
    });
    expect(cautionOf({}, '2027-10-10')?.title).toBe('Too late for 2027');
  });
});

it('the seasons are those with something in them, and always the one to plan now', () => {
  const seasons = (items: GrowItem[], plantings: Planting[]) =>
    seasonsOf({ items, plantings, beds }, lookup);
  expect(seasons([], [])).toEqual([2027]);
  // What has stood for years does not bring its first year back.
  expect(seasons([], [planting('rhubarb', { seasonYear: 2020, plan: {} })])).toEqual([2027]);
  const growing = planting('leek', { seasonYear: 2026, actual: { sowDirect: '2026-04-01' } });
  expect(seasons([item('garlic', { seasonYear: 2028 })], [growing])).toEqual([2026, 2027, 2028]);
});
