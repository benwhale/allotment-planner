import { describe, expect, it } from 'vitest';
import { leek, phacelia } from '@/domain/schedule/test-crops';
import type { Planting, Rect } from '@/domain/types';
import { canSplit, othersOn, placeFor, reshape, togetherWith } from './reshape';
import { aBed, aGrown, onMixGround, threeSisters } from './test-grown';

const today = '2027-07-05';
const rect = (x: number, y: number, w: number, h: number): Rect => ({ type: 'rect', x, y, w, h });
const leeks = (over: Partial<Planting> = {}) =>
  aGrown(today, leek, { actual: { plantOut: '2027-06-02' }, plantCount: 80, ...over });
const counts = (parts: ReturnType<typeof reshape>) =>
  parts.map((part) => part.map(({ plantCount }) => plantCount));

describe('another space for what is growing', () => {
  it('is full again when the ground was full, and else has no plants that nobody put there', () => {
    expect(counts(reshape([leeks()], rect(0, 0, 150, 120), aBed))).toEqual([[40]]);
    const few = leeks({ plantCount: 30, region: rect(0, 0, 150, 120) });
    expect(counts(reshape([few], rect(0, 0, 300, 120), aBed))).toEqual([[30]]);
    expect(counts(reshape([few], rect(0, 0, 75, 120), aBed))).toEqual([[20]]);
  });

  it('is the whole bed without a region of its own, so that it grows with the bed', () => {
    const [[all] = []] = reshape([leeks()], rect(0, 0, 300, 120), aBed);
    expect(all?.region).toBeUndefined();
  });

  it('is split into halves with as many plants in all', () => {
    const [[first] = [], [second] = []] = reshape([leeks()], rect(0, 0, 300, 120), aBed, {
      isSplit: true,
    });
    expect([first?.region, second?.region]).toEqual([rect(0, 0, 150, 120), rect(150, 0, 150, 120)]);
    expect([first?.plantCount, second?.plantCount]).toEqual([40, 40]);
    const odd = leeks({ plantCount: 31 });
    expect(counts(reshape([odd], rect(0, 0, 300, 120), aBed, { isSplit: true }))).toEqual([
      [16],
      [15],
    ]);
  });

  it('has no number for what is scattered', () => {
    const flowers = aGrown(today, phacelia, { layout: 'broadcast' });
    expect(counts(reshape([flowers], rect(0, 0, 150, 120), aBed))).toEqual([[undefined]]);
  });

  it('goes for all that share the ground', () => {
    const corn = onMixGround('2027-01-05', 'sweetcorn', { id: 'corn' });
    const beans = onMixGround('2027-01-05', 'climbing-french-bean', {
      id: 'beans',
      hostId: 'corn',
    });
    const mix = togetherWith(beans, [beans, corn]);
    expect(mix.map(({ row }) => row.id)).toEqual(['corn', 'beans']);
    const [half = []] = reshape(mix, rect(0, 0, 120, 120), aBed);
    expect(half.map(({ region }) => region)).toEqual([rect(0, 0, 120, 120), rect(0, 0, 120, 120)]);
    const [corns, climbers] = half.map(({ fit }) => fit);
    expect(climbers?.pattern).toBe('beside');
    // No more beans than there is sweetcorn to climb.
    expect(climbers?.count).toBeLessThanOrEqual(corns?.count ?? 0);
  });

  it('is split only when there are plants for both halves', () => {
    const one = leeks({ plantCount: 1 });
    expect(canSplit([one], aBed)).toBe(false);
    expect(canSplit([leeks({ plantCount: 2 })], aBed)).toBe(true);
    const corn = onMixGround('2027-01-05', 'sweetcorn', { id: 'corn' });
    const squash = { id: 'squash', hostId: 'corn', plantCount: 1 };
    const mix = [corn, onMixGround('2027-01-05', 'winter-squash', squash)];
    const [first, second] = reshape(mix, rect(0, 0, 240, 120), aBed, { isSplit: true });
    expect(first).toHaveLength(2);
    expect(second?.map(({ before }) => before.row.id)).toEqual(['corn']);
  });

  it('goes for one among them whose time was missed as well', () => {
    const [corn, beans] = threeSisters('2027-09-01');
    expect(beans).toMatchObject({ ground: null, expectation: { lapsed: true } });
    const mix = togetherWith(corn, [corn, beans]);
    expect(mix).toHaveLength(2);
    const [half] = reshape(mix, rect(0, 0, 120, 120), aBed);
    expect(half?.[1]?.region).toEqual(rect(0, 0, 120, 120));
    expect(half?.[1]?.plantCount).toBe(beans.planting.plantCount);
    const standing = onMixGround('2027-01-05', 'sweetcorn', { id: corn.row.id });
    const halves = reshape([standing, beans], rect(0, 0, 240, 120), aBed, { isSplit: true });
    expect(halves.map((half) => half.length)).toEqual([2, 1]);
    expect(canSplit([beans], aBed)).toBe(false);
  });

  it('goes to another bed with as many plants as it had, where there is room for them', () => {
    const few = leeks({ plantCount: 40, region: rect(0, 0, 150, 120) });
    const other = { ...aBed, id: 'other' };
    const taken = leeks({ id: 'taken', bedId: 'other', region: rect(0, 0, 100, 120) });
    const space = placeFor([few], other, aBed, [few, taken]);
    expect(space.x).toBeGreaterThanOrEqual(100);
    expect(counts(reshape([few], space, other, { from: aBed }))).toEqual([[40]]);
    expect(counts(reshape([few], rect(0, 0, 300, 120), other, { from: aBed }))).toEqual([[40]]);
    const [[less] = []] = reshape([few], rect(0, 0, 75, 120), other, { from: aBed });
    expect(less?.cutFrom).toBe(40);
    expect(less?.plantCount).toBeLessThan(40);
    // From pots at home, where nobody has said how many there are, it takes what is free.
    const pots = leeks({
      bedId: null,
      plantCount: undefined,
      actual: { sowIndoors: '2027-03-10' },
    });
    const [[potted] = []] = reshape([pots], rect(0, 0, 150, 120), other, { from: null });
    expect(potted?.plantCount).toBe(40);
  });

  it('says what else is there', () => {
    const one = leeks({ id: 'one', region: rect(0, 0, 100, 120), plantCount: 24 });
    const two = leeks({ id: 'two', region: rect(150, 0, 150, 120), plantCount: 40 });
    const on = (space: Rect) => othersOn([one], space, aBed, [one, two]).map(({ id }) => id);
    expect(on(rect(0, 0, 150, 120))).toEqual([]);
    expect(on(rect(0, 0, 200, 120))).toEqual(['two']);
  });
});
