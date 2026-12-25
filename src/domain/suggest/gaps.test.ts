import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { frost, list, planned, plot } from '@/test/drafting';
import { addDays } from '../dates';
import type { GrowItem, ISODate, Planting, Rect } from '../types';
import { gaps } from './gaps';

const left: Rect = { type: 'rect', x: 0, y: 0, w: 150, h: 120 };

const find = (
  plantings: Planting[],
  { today = '2027-04-12' as ISODate, items = [] as GrowItem[], withinDays = 365 } = {},
) =>
  gaps(
    {
      crops: builtInCatalogue.crops,
      items,
      packets: [],
      records: plot({ plantings }),
      frost,
      today,
    },
    { withinDays },
  );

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

  it('do not all get the same crops', () => {
    const ids = find([]).flatMap(({ fillers }) => fillers.map(({ cropId }) => cropId));
    expect(new Set(ids).size).toBe(4);
  });

  it('offer what is on the list in one place first', () => {
    const firsts = find([], { items: list('kohlrabi') }).map(({ fillers }) => fillers[0]?.cropId);
    expect(firsts.filter((id) => id === 'kohlrabi')).toHaveLength(1);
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
