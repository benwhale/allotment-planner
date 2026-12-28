import { describe, expect, it } from 'vitest';
import { buildCatalogue, builtInCatalogue } from '@/data/crops';
import { referenceFrost } from '@/domain/schedule';
import type { Packet } from '@/domain/seeds';
import type { Crop } from '@/domain/types';
import {
  bestPacket,
  cropGroups,
  type Shelf,
  type Show,
  showFrom,
  showsOf,
  whenWords,
} from './list';

const frost = referenceFrost(2027);
const today = '2027-03-10';
const builtIn: Shelf = builtInCatalogue;
const groups = (show: Show, search = '', shelf = builtIn) =>
  cropGroups(shelf, { show, search }, frost, today);
const names = (show: Show, search = '') =>
  groups(show, search).map((g) => [g.title, ...g.entries.map((e) => e.crop.name)]);

const oca: Crop = { ...(builtInCatalogue.crop('leek') as Crop), id: 'oca', name: 'Oca' };
const withOwn: Shelf = buildCatalogue([{ crop: oca }]);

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
      const [now] = cropGroups(builtIn, { show: 'now', search: '' }, frost, day);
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

  it('has what only some varieties are for while it is the time for that, and says so', () => {
    const on = (day: string, show: Show, search = '') =>
      cropGroups(builtIn, { show, search }, frost, day).flatMap(({ title, entries }) =>
        entries.map((e) => `${title}: ${e.variety?.name ?? e.crop.name}. ${whenWords(e, day)}`),
      );
    const beans = (rows: string[]) => rows.filter((row) => /: (Broad bean|Aquadulce)/.test(row));
    expect(beans(on('2027-11-01', 'now'))).toEqual([
      'Start now: Broad bean. Some varieties: sow outdoors now, until mid Nov',
    ]);
    expect(beans(on('2027-10-10', 'now'))).toEqual([
      'In the next four weeks: Broad bean. Some varieties: sow outdoors from late Oct',
    ]);
    expect(beans(on('2027-09-10', 'all'))).toEqual([
      'All crops: Broad bean. Sow outdoors from early Mar',
    ]);
    expect(beans(on('2027-11-01', 'all', 'aquadulce'))).toEqual([
      'Crops found: Aquadulce Claudia. Sow outdoors now, until mid Nov',
    ]);
    // Sets for autumn are for any that is sold then, so they come before seed for the few.
    expect(on('2027-09-10', 'now')).toContain('In the next four weeks: Onion. Plant from mid Sep');
  });

  it('searches all crops, whatever it shows', () => {
    expect(names('fruit', 'zucchini')).toEqual([['Crops found', 'Courgette']]);
    expect(names('all', 'rutabaga')).toEqual([['Crops found', 'Swede']]);
    expect(groups('all', 'musselburgh')[0]?.entries[0]?.variety?.name).toBe('Musselburgh');
    expect(groups('all', 'zzz')).toEqual([]);
  });

  it('offers the user’s own crops once there are any', () => {
    expect(showsOf(builtIn).map((s) => s.value)).not.toContain('own');
    expect(showsOf(withOwn).map((s) => s.value)).toContain('own');
    expect(groups('own', '', withOwn)[0]?.entries.map((e) => e.crop.id)).toEqual(['oca']);
    expect(groups('veg', '', withOwn).flatMap((g) => g.entries.map((e) => e.crop.id))).toContain(
      'oca',
    );
  });

  it('has the best packet of a crop, and of one of its varieties', () => {
    const packet = (id: string, state: string, varietyId?: string, left?: 'none') =>
      ({ crop: { id: 'leek' }, state, packet: { id, varietyId, left } }) as unknown as Packet;
    const all = [packet('old', 'replace', 'musselburgh'), packet('new', 'good', 'king-richard')];
    expect(bestPacket(all, 'leek')?.packet.id).toBe('new');
    expect(bestPacket(all, 'leek', 'musselburgh')?.packet.id).toBe('old');
    expect(bestPacket(all, 'carrot')).toBeUndefined();
  });

  it('shows everything when the address asks for something unknown', () => {
    expect(showFrom('fruit', builtIn)).toBe('fruit');
    for (const text of ['own', 'box', 'nonsense', null])
      expect(showFrom(text, builtIn)).toBe('all');
  });
});
