import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { aTree, frost, grew, list, planned, planting, plot } from '@/test/drafting';
import { testBed, testProblemLog } from '@/test/growing';
import type { PlotRecords } from '../grow-list/beds';
import type { SeedPacket } from '../types';
import { type SuggestInput, suggestForBed } from './for-bed';

const APRIL = '2027-04-12';

const packetOf = (cropId: string, over: Partial<SeedPacket> = {}): SeedPacket => ({
  id: `packet of ${cropId}`,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  rev: 1,
  cropId,
  varietyName: '',
  packedYear: 2027,
  ...over,
});

const input = (records: Partial<PlotRecords> = {}, over: Partial<SuggestInput> = {}) => ({
  crops: builtInCatalogue.crops,
  items: [],
  packets: [],
  records: plot(records),
  frost,
  today: APRIL,
  ...over,
});

const forBed = (asked: SuggestInput, { date = asked.today, bed = 'Bed 1', most = 8 } = {}) =>
  suggestForBed(bed, date, asked, most);
const all = (asked: SuggestInput) => forBed(asked, { most: 200 })?.suggestions ?? [];
const idsOf = (some: readonly { cropId: string }[]) => some.map(({ cropId }) => cropId);

describe('what could go into a bed', () => {
  it('is up to eight crops for now, the best first, each with its dates', () => {
    const found = forBed(input());
    expect(found?.gap).toMatchObject({ from: APRIL, until: null, share: 1 });
    expect(found?.suggestions).toHaveLength(8);
    for (const { window, dated, bedId } of found?.suggestions ?? []) {
      expect(window.to >= APRIL).toBe(true);
      expect(dated.plan.firstHarvest ?? dated.plan.clear).toBeDefined();
      expect(bedId).toBe('Bed 1');
    }
  });

  it('is of more than one or two families', () => {
    const families = forBed(input())?.suggestions.map(({ crop }) => crop.family);
    expect(new Set(families).size).toBeGreaterThanOrEqual(5);
  });

  it('is never what catches a disease in the soil', () => {
    expect(idsOf(all(input()))).toContain('summer-cabbage');
    const problemLogs = [testProblemLog('2026-07-01', 'clubroot', { bedId: 'Bed 1' })];
    const after = all(input({ problemLogs }));
    expect(after.length).toBeGreaterThan(20);
    expect(idsOf(after)).not.toContain('summer-cabbage');
    expect(after.flatMap(({ cons }) => cons).filter(({ level }) => level === 'avoid')).toEqual([]);
  });

  it('is of another family than last year’s before it is of the same one', () => {
    const after = input({ plantings: [grew('summer-cabbage', 'Bed 1')] });
    const shown = forBed(after)?.suggestions ?? [];
    expect(shown).toHaveLength(8);
    expect(shown.map(({ crop }) => crop.family)).not.toContain('brassicaceae');
    // It is not ruled out, but comes a long way down with a warning.
    const cabbage = all(after).find(({ cropId }) => cropId === 'summer-cabbage');
    expect(cabbage?.cons).toMatchObject([
      { level: 'caution', title: 'Its family was here lately' },
    ]);
  });

  it('does not say that a bed has had none of a family that is growing in it', () => {
    const half = { type: 'rect', x: 0, y: 0, w: 150, h: 120 } as const;
    const beans = planting('broad-bean', 'Bed 1', {
      seasonYear: 2027,
      region: half,
      methodId: 'autumn-direct-sow',
      actual: { sowDirect: '2026-11-05' },
    });
    const all = forBed(input({ plantings: [grew('kale', 'Bed 1'), beans] }), { most: 200 });
    const peas = all?.suggestions.find(({ cropId }) => cropId === 'pea');
    expect(peas).toBeDefined();
    expect(peas?.reasons.map(({ kind }) => kind)).not.toContain('rotation-clear');
    const onions = all?.suggestions.find(({ cropId }) => cropId === 'onion');
    expect(onions?.reasons.map(({ kind }) => kind)).toContain('rotation-clear');
  });

  it('is for the ground that a crop left, and not for another part of the bed', () => {
    const [left, right] = [0, 150].map((x) => ({ type: 'rect', x, y: 0, w: 150, h: 120 }) as const);
    const leeks = planting('leek', 'Bed 1', {
      seasonYear: 2027,
      region: right,
      actual: { plantOut: '2027-04-01' },
    });
    const asked = input({ plantings: [leeks] });
    const gapFor = (region: typeof left) =>
      suggestForBed('Bed 1', asked.today, asked, 3, { region })?.gap;
    expect(gapFor(left)).toMatchObject({ from: APRIL });
    expect(gapFor(left)?.ground.w).toBeLessThanOrEqual(150);
    // That is free only once the leeks are out.
    expect((gapFor(right)?.from ?? '') > APRIL).toBe(true);
  });

  it('is never what stays for years, a tree, or what needs a greenhouse', () => {
    const ids = idsOf(all(input()));
    for (const id of ['rhubarb', 'strawberry', 'apple', 'tomato-greenhouse']) {
      expect(ids).not.toContain(id);
    }
    // Those that are better under cover only when their owner asks for them.
    expect(ids).not.toContain('aubergine');
    expect(idsOf(all(input({}, { items: list('aubergine') })))).toContain('aubergine');
    const beds = [testBed('Bed 1', { cover: 'greenhouse' })];
    const covered = idsOf(all(input({ beds })));
    expect(covered).toContain('tomato-greenhouse');
    expect(covered).toContain('aubergine');
  });

  it('puts first what is on the grow list, and then what is in the seed box', () => {
    const rank = (asked: SuggestInput, id: string) => idsOf(all(asked)).indexOf(id);
    const plain = rank(input(), 'swede');
    const boxed = input({}, { packets: [packetOf('swede')] });
    expect(rank(boxed, 'swede')).toBeLessThan(plain);
    expect(all(boxed).find(({ cropId }) => cropId === 'swede')?.packet?.id).toBe('packet of swede');

    const [first] = all(input({}, { items: list('kohlrabi') }));
    expect(first).toMatchObject({ cropId: 'kohlrabi', item: { id: 'kohlrabi' } });
  });

  it('does not count seed that is too old, or a crop on the list that has a bed by now', () => {
    const old = all(input({}, { packets: [packetOf('parsnip', { packedYear: 2019 })] }));
    expect(old.find(({ cropId }) => cropId === 'parsnip')?.packet).toBeNull();
    const plantings = [planned('kohlrabi', 'Bed 2', APRIL, { growItemId: 'kohlrabi' })];
    const placed = all(input({ plantings }, { items: list('kohlrabi') }));
    expect(placed.find(({ cropId }) => cropId === 'kohlrabi')?.item).toBeNull();
  });

  it('is not what its owner left out of the season', () => {
    const items = list(['courgette', { leftOut: 2027 }]);
    expect(idsOf(all(input()))).toContain('courgette');
    expect(idsOf(all(input({}, { items })))).not.toContain('courgette');
  });

  it('says what speaks for a crop and against it', () => {
    const near = all(input({ trees: [aTree(150, 200)] }));
    const thirsty = near.find(({ cropId }) => cropId === 'courgette');
    expect(thirsty?.cons.map(({ title }) => title)).toContain('Thirsty roots');
    expect(thirsty?.cautions.some(({ kind }) => kind === 'tree')).toBe(true);

    const after = all(input({ plantings: [grew('potato-maincrop', 'Bed 1')] }));
    expect(after.some(({ reasons }) => reasons.some(({ kind }) => kind === 'rotation-clear'))).toBe(
      true,
    );
  });
});

describe('ground that is not free all the time', () => {
  it('only takes what is out again before the next crop goes in', () => {
    const plantings = [planned('leek', 'Bed 1', '2027-04-15')];
    const found = forBed(input({ plantings }), { most: 200 });
    const until = found?.gap.until;
    expect(until).toMatch(/^2027-0[67]/);
    expect(found?.gap.next).toEqual({ cropId: 'leek' });
    expect(idsOf(found?.suggestions ?? [])).toContain('radish');
    expect(idsOf(found?.suggestions ?? [])).not.toContain('winter-squash');
  });

  it('is looked for later in the year when the bed is full now', () => {
    const plantings = [
      planting('garlic', 'Bed 1', {
        methodId: 'autumn-sets',
        seasonYear: 2027,
        actual: { sowDirect: '2026-10-20' },
      }),
    ];
    const found = forBed(input({ plantings }));
    const from = found?.gap.from ?? '';
    expect(from > '2027-05-15' && from < '2027-09-01').toBe(true);
    expect(found?.suggestions.length).toBeGreaterThan(0);
    for (const { dated, window } of found?.suggestions ?? []) {
      const inGround = dated.plan.plantOut?.from ?? window.from;
      expect(inGround >= from).toBe(true);
    }
  });

  it('can be beside other crops, which are not in the way but do count', () => {
    const region = { type: 'rect', x: 0, y: 0, w: 150, h: 120 } as const;
    const plantings = [
      planned('kale', 'Bed 1', APRIL, { region, actual: { plantOut: '2027-04-10' } }),
    ];
    const found = forBed(input({ plantings }), { most: 200 });
    expect(found?.gap).toMatchObject({ from: APRIL, share: 0.5, ground: { x: 150, w: 150 } });
    const cabbage = found?.suggestions.find(({ cropId }) => cropId === 'summer-cabbage');
    expect(cabbage?.reasons).toContainEqual({ kind: 'family-together', group: 'brassica' });
  });

  it('can begin on a day that is still to come', () => {
    const found = forBed(input(), { date: '2027-08-17' });
    expect(found?.gap.from).toBe('2027-08-17');
    expect(idsOf(found?.suggestions ?? [])).not.toContain('sweetcorn');
  });

  it('is none in a bed for trees, for seedlings or for what stays', () => {
    const inBed = (over: Parameters<typeof testBed>[1]) =>
      forBed(input({ beds: [testBed('Bed 1', over)] }));
    expect(inBed({ use: 'perennial' })).toBeNull();
    expect(inBed({ use: 'nursery' })).toBeNull();
    expect(forBed(input({ trees: [aTree(150, 60)] }))).toBeNull();
    expect(forBed(input(), { bed: 'no such bed' })).toBeNull();
  });
});
