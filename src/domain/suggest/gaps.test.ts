import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { at, frost, inputFor, list, planned, plot, proposed } from '@/test/drafting';
import { testAmendment } from '@/test/growing';
import { addDays } from '../dates';
import type { Amendment, GrowItem, ISODate, Planting, Rect } from '../types';
import { storedDraft } from './drafted';
import { suggestForBed } from './for-bed';
import { gaps } from './gaps';

const left: Rect = { type: 'rect', x: 0, y: 0, w: 150, h: 120 };

const keys = (some: readonly { key: string }[] = []) => some.map(({ key }) => key);

const inputOn = (
  plantings: Planting[],
  today: ISODate,
  items: GrowItem[],
  amendments: Amendment[] = [],
) => ({
  crops: builtInCatalogue.crops,
  items,
  packets: [],
  records: plot({ plantings, amendments }),
  frost,
  today,
});

const find = (
  plantings: Planting[],
  { today = '2027-04-12' as ISODate, items = [] as GrowItem[], withinDays = 365 } = {},
) => gaps(inputOn(plantings, today, items), { withinDays });

/** In the ground since March, and lifted in summer. */
const early = planned('potato-first-early', 'Bed 1', '2027-03-20', {
  actual: { sowDirect: '2027-03-28' },
});
/** Sown, and to be planted out. */
const leeks = planned('leek', 'Bed 1', '2027-04-15', { actual: { sowIndoors: '2027-04-12' } });

describe('the gaps of a year', () => {
  it('are each bed that is free, with the two crops that suit it best', () => {
    const found = find([]);
    expect(found.map(({ bed }) => bed.id)).toEqual(['Bed 1', 'Bed 2']);
    for (const { from, until, fillers } of found) {
      expect([from, until]).toEqual(['2027-04-12', null]);
      expect(fillers).toHaveLength(2);
    }
  });

  it('have what the bed itself says, in the same order', () => {
    const items = list('kohlrabi', 'leek', 'beetroot');
    const amendments = [testAmendment('Bed 2', 'manure', '2026-11-08')];
    for (const today of ['2027-02-01', '2027-04-12', '2027-07-14'] as const) {
      const input = inputOn([early], today, items, amendments);
      const found = gaps(input, { most: 3 });
      for (const { id } of input.records.beds) {
        const own = suggestForBed(id, today, input, 3);
        const first = found.find(({ bed }) => bed.id === id);
        expect(first).toBeDefined();
        expect(first?.from).toBe(own?.gap.from);
        expect(keys(first?.fillers)).toEqual(keys(own?.suggestions));
      }
    }
  });

  it('also begin when a crop has gone, and follow-ons are sown in time for that', () => {
    const [now, then] = find([early], { today: '2027-05-10' }).sort((a, b) =>
      a.from.localeCompare(b.from),
    );
    expect(now?.bed.id).toBe('Bed 2');
    expect(then).toMatchObject({ bed: { id: 'Bed 1' }, until: null });
    const from = then?.from ?? '';
    expect(from > '2027-06-15' && from < '2027-09-15').toBe(true);
    for (const { dated, window } of then?.fillers ?? []) {
      expect((dated.plan.plantOut?.from ?? window.from) >= from).toBe(true);
    }
  });

  it('are the free part of a bed, and all of it once that is free', () => {
    const early = planned('potato-first-early', 'Bed 1', '2027-03-20', { region: left });
    const inBed = find([early]).filter(({ bed }) => bed.id === 'Bed 1');
    expect(inBed.map(({ share }) => share)).toEqual([0.5, 1]);
    expect(inBed[0]?.ground).toMatchObject({ x: 150, w: 150 });
  });

  it('are three weeks long or more, and have no crop that is too slow for them', () => {
    const [gap] = find([leeks]).filter(({ bed }) => bed.id === 'Bed 1');
    const until = gap?.until as ISODate;
    expect(until > '2027-05-15').toBe(true);
    expect(gap?.fillers.length).toBeGreaterThan(0);
    for (const { dated, window } of gap?.fillers ?? []) {
      expect(window.from < until).toBe(true);
      expect((dated.plan.firstHarvest?.from ?? '') < until).toBe(true);
    }
    const today = addDays(until, -14);
    expect(
      find([leeks], { today }).some(({ bed, from }) => bed.id === 'Bed 1' && from === today),
    ).toBe(false);
  });

  it('can be only those of the next few days', () => {
    const found = find([early], { today: '2027-05-10', withinDays: 14 });
    expect(found.map(({ bed }) => bed.id)).toEqual(['Bed 2']);
  });
});

describe('what is asked of a bed for one season', () => {
  it('has the crops that would do better in another one', () => {
    const today = '2027-08-10';
    const input = inputOn([], today, []);
    const inSeason = (season: number) =>
      suggestForBed('Bed 1', today, input, 200, { isFor: (one) => one.season === season })
        ?.suggestions ?? [];
    const both = suggestForBed('Bed 1', today, input, 200)?.suggestions ?? [];
    const [now, next] = [inSeason(2027), inSeason(2028)];
    expect(new Set([...now, ...next].map(({ season }) => season))).toEqual(new Set([2027, 2028]));
    // A crop is there once when nobody asks for a season, and for each season that it can have.
    const twice = now.filter(({ cropId }) => next.some((one) => one.cropId === cropId));
    expect(twice.length).toBeGreaterThan(0);
    expect(now.length + next.length).toBe(both.length + twice.length);
  });
});

describe('a draft that nobody has used yet', () => {
  const today = '2027-04-12';
  const wished = list('winter-squash', 'leek');
  const items = proposed(inputFor(wished, plot(), { today }));
  const input = inputOn([], today, items);
  const drafted = storedDraft(input);

  it('has its crops in their beds', () => {
    const there = [...drafted.values()].flat();
    expect(there.map(({ crop }) => crop.id).sort()).toEqual(['leek', 'winter-squash']);
    for (const [bedId, standing] of drafted) {
      for (const { row, isDrafted } of standing) {
        const item = items.find(({ id }) => id === row.growItemId);
        expect(item?.place?.bedId).toBe(bedId);
        expect(isDrafted).toBe(true);
      }
    }
  });

  it('is not suggested again, and its ground is taken from the day that it goes in', () => {
    const found = gaps({ ...input, drafted }, { most: 8 });
    const ids = found.flatMap(({ fillers }) => fillers.map(({ item }) => item?.id));
    expect(ids).not.toContain('leek');
    expect(ids).not.toContain('winter-squash');
    const next = found.flatMap((gap) => (gap.next?.isDrafted ? gap.next.cropId : []));
    expect(next.length).toBeGreaterThan(0);
  });

  it('keeps one of two of the same crop when the other has gone into its bed', () => {
    const two = proposed(inputFor(list('leek', ['leek', { id: 'more-leeks' }]), plot(), { today }));
    expect(two.map(({ place }) => place?.seasonYear)).toEqual([2027, 2027]);
    for (const [used, kept] of [two, [...two].reverse()]) {
      if (!used?.place || !kept) throw new Error('There should be two');
      const row = planned('leek', used.place.bedId, '2027-04-15', { growItemId: used.id });
      const standing = [...storedDraft(inputOn([row], today, two)).values()].flat();
      expect(standing.map((one) => one.row.growItemId)).toEqual([kept.id]);
    }
  });

  it('leaves out what is planted by now, left out, or for a season that is over', () => {
    const [squash] = items;
    if (!squash) throw new Error('There should be one');
    const row = planned('winter-squash', 'Bed 1', '2027-05-20', { growItemId: squash.id });
    const none = (records: Planting[], some: GrowItem[]) =>
      [...storedDraft(inputOn(records, today, some)).values()].flat();
    expect(none([row], [squash])).toEqual([]);
    expect(none([], [{ ...squash, leftOut: 2027 }])).toEqual([]);
    const past = list(['leek', { seasonYear: 2026, ...at('Bed 1', 0, 6, { seasonYear: 2026 }) }]);
    expect(none([], past)).toEqual([]);
  });
});
