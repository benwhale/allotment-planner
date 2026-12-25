import { describe, expect, it, vi } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { allCrops, garlic, leek, lettuce } from '@/domain/schedule/test-crops';
import type { Bed } from '@/domain/types';
import type { Grown } from '../model/grown';
import { adviceOn } from '../model/plan';
import { aBed, aGrown, growing, onMixGround, threeSisters } from '../model/test-grown';
import { createFlags } from './flags';

vi.mock('../model/plan', async (load) => {
  const real = await load<typeof import('../model/plan')>();
  return { ...real, adviceOn: vi.fn(real.adviceOn) };
});

const today = '2026-12-24';
const bed = { ...aBed, name: 'Bed 1' } as Bed;
const known = {
  growing: growing(today) as Parameters<ReturnType<typeof createFlags>>[0]['growing'],
  records: {
    amendments: [],
    problemLogs: [],
    crops: (id: string) => allCrops.find((crop) => crop.id === id),
    around: { plot: { northBearingDeg: 0 }, trees: [], areas: [], structures: [] },
  },
};
const flags = (all: Grown[], beds = [bed], flagsOn = createFlags()) =>
  flagsOn({
    all,
    beds,
    growing: known.growing,
    advice: { ...known.records, plantings: all.map(({ row }) => row) },
  });
const lastYear = aGrown(today, garlic, {
  id: 'garlic',
  seasonYear: 2026,
  plan: {},
  actual: { plantOut: '2025-11-01', clear: '2026-07-20' },
});

describe('the plans that are not in a good place', () => {
  it('are those that their sheet has a warning about', () => {
    const [leeks, salad] = [aGrown(today, leek, { id: 'leeks' }), aGrown(today, lettuce)];
    expect(flags([leeks])).toEqual({});
    // The onion family again, a year later.
    expect(flags([lastYear, leeks])).toEqual({ leeks: 'avoid' });
    expect(flags([lastYear, salad])).toEqual({});
  });

  it('are counted once for all the sowings of a crop, and only while they are plans', () => {
    const sowing = (id: string, over = {}) =>
      aGrown(today, leek, { id, successionGroupId: 'group', ...over });
    expect(flags([lastYear, sowing('a'), sowing('b')])).toEqual({ group: 'avoid' });
    const sown = { actual: { sowSeedbed: '2026-12-01', plantOut: '2026-12-10' } };
    expect(flags([lastYear, aGrown(today, leek, { id: 'leeks', ...sown })])).toEqual({});
  });

  it('are judged with what is to grow among them, which has no tile of its own', () => {
    const now = '2027-01-05';
    const [corn, beans, squash] = threeSisters(now);
    const from = { from: '2027-06-02', to: '2027-06-02' };
    const early = { ...beans.row, plan: { ...beans.row.plan, sowDirect: from } };
    const all = [corn, onMixGround(now, 'climbing-french-bean', early), squash];
    const catalogue = builtInCatalogue;
    const judge = (some: Grown[]) =>
      createFlags()({
        all: some,
        beds: [bed],
        growing: { ...known.growing, catalogue, today: now },
        advice: { ...known.records, crops: catalogue.crop, plantings: some.map(({ row }) => row) },
      });
    expect(judge([corn, beans, squash])).toEqual({});
    expect(judge(all)).toEqual({ sweetcorn: 'caution' });
  });

  it('are looked for again only in the beds that have changed', () => {
    const other = { ...bed, id: 'other', name: 'Bed 2' } as Bed;
    const half = (x: number) => ({ region: { type: 'rect', x, y: 0, w: 150, h: 120 } }) as const;
    const leeks = aGrown(today, leek, { id: 'leeks', ...half(0) });
    const salad = aGrown(today, lettuce, { id: 'salad', bedId: 'other', ...half(150) });
    const flagsOn = createFlags();
    const now = (all: Grown[]) => {
      vi.mocked(adviceOn).mockClear();
      return [flags(all, [bed, other], flagsOn), vi.mocked(adviceOn).mock.calls.length];
    };
    expect(now([lastYear, leeks, salad])).toEqual([{ leeks: 'avoid' }, 2]);
    expect(now([lastYear, leeks, salad])).toEqual([{ leeks: 'avoid' }, 0]);
    // The leeks move to the other bed, which changes both.
    const moved = aGrown(today, leek, { id: 'leeks', bedId: 'other', ...half(0) });
    expect(now([lastYear, moved, salad])).toEqual([{}, 2]);
    expect(now([lastYear, moved])).toEqual([{}, 1]);
  });

  it('are none whose bed is gone', () => {
    expect(flags([lastYear, aGrown(today, leek, { id: 'leeks', bedId: null })])).toEqual({});
  });
});
