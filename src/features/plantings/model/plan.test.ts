import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { allCrops, garlic, leek, lettuce } from '@/domain/schedule/test-crops';
import type { Bed, GrowItem } from '@/domain/types';
import type { Records } from './advice';
import { adviceOn, amongFor, besides, leavingWith, plannedWith, wayOutOf } from './plan';
import { aBed, aGrown, day, growing, onMixGround, threeSisters } from './test-grown';

const today = '2027-01-05';
const item = { id: 'lettuces', cropId: 'lettuce', seasonYear: 2027 } as GrowItem;
/** Three sowings of a crop on the list, of which the first ones may have been made. */
const sowings = (made = 0, growItemId?: string) =>
  [0, 1, 2].map((n) =>
    aGrown(today, lettuce, {
      id: `sowing-${n}`,
      methodId: 'direct-sow',
      successionGroupId: 'group',
      successionIndex: n,
      ...(growItemId && { growItemId }),
      ...(n < made && { actual: { sowDirect: '2027-01-02' } }),
    }),
  );
const ids = (some: { row: { id: string } }[]) => some.map(({ row }) => row.id);

describe('what is planned together', () => {
  it('is a crop with the repeat sowings that nobody has made', () => {
    const all = [...sowings(1), aGrown(today, lettuce, { id: 'other' })];
    const [first, second] = all;
    if (!first || !second) throw new Error('no sowings');
    expect(ids(plannedWith(second, all))).toEqual(['sowing-1', 'sowing-2']);
    expect(ids(plannedWith(first, all))).toEqual(['sowing-1', 'sowing-2']);
    expect(ids(plannedWith(all[3] ?? first, all))).toEqual(['other']);
  });
});

describe('the way out of a bed', () => {
  it('leads back to the crop on the list, or to a new entry', () => {
    const plan = sowings(0, item.id);
    expect(wayOutOf(plan, plan, [item])).toEqual({ wanted: item, isOpen: true, hasBegun: false });
    const unlisted = sowings();
    expect(wayOutOf(unlisted, unlisted, [item])).toMatchObject({ wanted: undefined, isOpen: true });
    expect(wayOutOf([], [], [item]).isOpen).toBe(false);
  });

  it('is closed once the crop has been started', () => {
    const all = sowings(1);
    expect(wayOutOf(all.slice(1), all, [])).toEqual({
      wanted: undefined,
      isOpen: false,
      hasBegun: true,
    });
  });

  it('is closed while another planting is for the same crop on the list', () => {
    const plan = sowings(0, item.id);
    const elsewhere = aGrown(today, lettuce, { id: 'elsewhere', growItemId: item.id });
    const out = wayOutOf(plan, [...plan, elsewhere], [item]);
    expect(out).toEqual({ wanted: undefined, isOpen: false, hasBegun: false });
  });
});

describe('a plan with others among it', () => {
  const [corn, beans, squash] = threeSisters(today);
  const leeks = onMixGround(today, 'leek');
  const all = [corn, beans, squash, leeks];

  it('is not in the way of itself, and nor is what goes along', () => {
    expect(ids(besides([corn], all))).toEqual(['leek']);
    // One of the others leaves the rest where they are.
    expect(ids(besides([beans], all))).toEqual(['sweetcorn', 'winter-squash', 'leek']);
  });

  it('is what its guests are to grow among, for as long as they stay in that bed', () => {
    expect(amongFor([beans], aBed, all)?.map(({ row }) => row.id)).toEqual([
      'sweetcorn',
      'winter-squash',
    ]);
    expect(amongFor([beans], { id: 'other' }, all)).toBeUndefined();
    expect(amongFor([corn], aBed, all)).toBeUndefined();
    const failed = onMixGround(today, 'sweetcorn', { ...corn.row, failed: true });
    const gone = onMixGround(today, 'winter-squash', { ...squash.row, failed: true });
    expect(amongFor([beans], aBed, [failed, beans, gone])).toBeUndefined();
  });

  it('leaves with what is only planned among it, each on its own way out', () => {
    const wanted = { id: 'squash', cropId: 'winter-squash', seasonYear: 2027 } as GrowItem;
    const listed = onMixGround(today, 'winter-squash', { ...squash.row, growItemId: wanted.id });
    expect(leavingWith([corn], [corn, beans, listed], [wanted])).toEqual([
      { plantings: [beans], wanted: undefined, isOpen: true },
      { plantings: [listed], wanted, isOpen: true },
    ]);
    // What has been sown already stays where it is.
    const sown = { ...squash.row, actual: { sowIndoors: '2027-01-02' } };
    const pots = onMixGround(today, 'winter-squash', sown);
    expect(leavingWith([corn], [corn, pots], [])).toEqual([]);
    expect(leavingWith([beans], all, [])).toEqual([]);
  });
});

describe('the advice on a plan', () => {
  const bed = { ...aBed, name: 'Bed 1' } as Bed;
  const records = (all: ReturnType<typeof aGrown>[]): Records => ({
    plantings: all.map(({ row }) => row),
    amendments: [],
    problemLogs: [],
    crops: (id) => allCrops.find((crop) => crop.id === id),
    around: { plot: { northBearingDeg: 0 }, trees: [], areas: [], structures: [] },
  });
  const advised = (plan: ReturnType<typeof aGrown>[], others: ReturnType<typeof aGrown>[]) => {
    const all = [...others, ...plan];
    return adviceOn(plan, bed, { all, growing: growing(today), records: records(all) });
  };

  it('is what its form would say, and takes no notice of the plan itself', () => {
    const leeks = aGrown(today, leek, { id: 'leeks' });
    expect(advised([leeks], [])).toEqual([]);
    const before = aGrown(today, garlic, {
      id: 'garlic',
      seasonYear: 2026,
      plan: {},
      actual: { plantOut: '2025-11-01', clear: '2026-07-20' },
    });
    expect(advised([leeks], [before])).toMatchObject([
      { id: 'rotation', level: 'avoid', title: 'Too soon for this bed' },
    ]);
  });

  it('tells what to look out for with each crop among it, by its name', () => {
    const [corn, beans, squash] = threeSisters(today);
    const early = { ...beans.row, plan: { ...beans.row.plan, sowDirect: day('2027-06-02') } };
    const all = [corn, onMixGround(today, 'climbing-french-bean', early), squash];
    const advice = adviceOn([corn], bed, {
      all,
      growing: growing(today, { catalogue: builtInCatalogue }),
      records: { ...records(all), crops: builtInCatalogue.crop },
    });
    expect(advice.map(({ level, title }) => [level, title])).toEqual([
      ['caution', 'Climbing French beans: too soon for the sweetcorn'],
      ['tip', 'Add manure or compost first'],
    ]);
  });

  it('tells of another crop that has the same ground', () => {
    const leeks = aGrown(today, leek, { id: 'leeks' });
    const others = aGrown(today, lettuce, { id: 'salad', plan: leeks.row.plan });
    expect(advised([leeks], [others]).map(({ id }) => id)).toContain('room');
    expect(advised([], [others])).toEqual([]);
  });
});
