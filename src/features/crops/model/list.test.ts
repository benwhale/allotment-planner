import { describe, expect, it } from 'vitest';
import { buildCatalogue, builtInCatalogue } from '@/data/crops';
import { referenceFrost } from '@/domain/schedule';
import type { Crop } from '@/domain/types';
import { cropGroups, type Show, showFrom, showsOf } from './list';

const frost = referenceFrost(2027);
const today = '2027-03-10';
const groups = (show: Show, search = '', catalogue = builtInCatalogue) =>
  cropGroups(catalogue, { show, search }, frost, today);
const names = (show: Show, search = '') =>
  groups(show, search).map((g) => [g.title, ...g.entries.map((e) => e.crop.name)]);

const oca: Crop = { ...(builtInCatalogue.crop('leek') as Crop), id: 'oca', name: 'Oca' };
const withOwn = buildCatalogue([{ crop: oca }]);

describe('the crop list', () => {
  it('shows every crop by name', () => {
    const [all, ...rest] = names('all');
    expect(rest).toEqual([]);
    expect(all).toHaveLength(1 + builtInCatalogue.crops.length);
    expect(all?.slice(0, 4)).toEqual(['All crops', 'Apple', 'Asparagus', 'Aubergine']);
  });

  it('groups vegetables by the family that they move round the plot with', () => {
    const veg = names('veg');
    expect(veg[0]?.[0]).toBe('Brassicas');
    expect(veg.find(([title]) => title === 'Alliums')).toContain('Leek');
    expect(veg.flatMap((g) => g.slice(1))).toHaveLength(
      builtInCatalogue.crops.filter((c) => c.category === 'veg').length,
    );
  });

  it('puts what closes first at the top of what can be started now', () => {
    for (const day of [today, '2027-05-10']) {
      const [now] = cropGroups(builtInCatalogue, { show: 'now', search: '' }, frost, day);
      const starts = now?.entries.map(({ start }) => start) ?? [];
      // Each row names the end of its best time or, once that is over, the very last day.
      const ends = starts.map((s) => (s.bestUntil < day ? s.window.to : s.bestUntil));
      expect(ends).toEqual([...ends].sort());
      expect(ends[0] && ends[0] >= day).toBe(true);
      expect(starts.some((s) => s.bestUntil < day)).toBe(day !== today);
    }
  });

  it('goes on with what can be started soon', () => {
    const [now, soon] = groups('now');
    expect(now?.title).toBe('Start now');
    expect(soon?.title).toBe('In the next four weeks');
    for (const { start } of soon?.entries ?? []) {
      expect(start.window.from > today && start.window.from <= '2027-04-07').toBe(true);
    }
  });

  it('searches all crops, whatever it shows', () => {
    expect(names('fruit', 'zucchini')).toEqual([['Crops found', 'Courgette']]);
    expect(names('all', 'rutabaga')).toEqual([['Crops found', 'Swede']]);
    expect(groups('all', 'musselburgh')[0]?.entries[0]?.variety?.name).toBe('Musselburgh');
    expect(groups('all', 'zzz')).toEqual([]);
  });

  it('offers the user’s own crops once there are any', () => {
    expect(showsOf(builtInCatalogue).map((s) => s.value)).not.toContain('own');
    expect(showsOf(withOwn).map((s) => s.value)).toContain('own');
    expect(groups('own', '', withOwn)[0]?.entries.map((e) => e.crop.id)).toEqual(['oca']);
    expect(groups('veg', '', withOwn).flatMap((g) => g.entries.map((e) => e.crop.id))).toContain(
      'oca',
    );
  });

  it('shows everything when the address asks for something unknown', () => {
    expect(showFrom('fruit', builtInCatalogue)).toBe('fruit');
    expect(showFrom('own', builtInCatalogue)).toBe('all');
    expect(showFrom('nonsense', builtInCatalogue)).toBe('all');
    expect(showFrom(null, builtInCatalogue)).toBe('all');
  });
});
