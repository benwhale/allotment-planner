import { describe, expect, it } from 'vitest';
import { addDays, daysBetween } from '../dates';
import { climate, cropNamed } from '../forecast/test-season';
import type { CropMethod, ISODate } from '../types';
import { warmthOf } from '../weather';
import {
  asPlanned,
  editWindow,
  expectationOf,
  methodOf,
  midpoint,
  type Plan,
  planFrom,
  resetWindow,
  successionPlan,
} from '.';
import { frost } from './test-crops';

const warmth = warmthOf([], climate, '2027-01-01');

const run = (
  id: string,
  methodId: CropMethod['id'],
  firstSow: ISODate,
  count: number,
  intervalDays: number,
  known: Parameters<typeof successionPlan>[2]['warmth'] = warmth,
) => {
  const crop = cropNamed(id);
  const choice = { crop, method: methodOf(crop, methodId) };
  const options = { firstSow, count, intervalDays, warmth: known };
  return { crop, ...successionPlan(choice, frost, options) };
};

const gaps = (days: readonly ISODate[]) =>
  days.slice(1).map((day, i) => daysBetween(days[i] as ISODate, day));
const pickedOn = ({ firstHarvest }: Plan) => midpoint(firstHarvest as { from: string; to: string });

describe('sowings that are spaced by warmth', () => {
  it('leaves longer gaps between early sowings, so that the pickings come evenly', () => {
    const { sowings } = run('lettuce-hearting', 'direct-sow', '2027-03-27', 5, 14);
    const sown = gaps(sowings.map(({ date }) => date));
    expect(sowings).toHaveLength(5);
    expect(sown[0]).toBeGreaterThan(17);
    expect(gaps(sowings.map(({ plan }) => pickedOn(plan)))).toEqual([14, 14, 14, 14]);
  });

  it('sows closer together towards autumn', () => {
    const { sowings } = run('lettuce-hearting', 'direct-sow', '2027-06-20', 3, 14);
    const sown = gaps(sowings.map(({ date }) => date));
    expect(sown.at(-1)).toBeLessThan(14);
    expect(Math.min(...sown)).toBeGreaterThanOrEqual(3);
  });

  it('keeps the first sowing, and expects an early one to take longer than one in summer', () => {
    const [byWarmth] = run('radish', 'direct-sow', '2027-03-15', 3, 14).sowings;
    const [byDays] = run('radish', 'direct-sow', '2027-03-15', 3, 14, null).sowings;
    expect(byWarmth?.plan.sowDirect).toEqual(byDays?.plan.sowDirect);
    expect(pickedOn(byWarmth?.plan ?? {}) > pickedOn(byDays?.plan ?? {})).toBe(true);
  });

  it('leaves a picking alone that somebody chose a day for', () => {
    const crop = cropNamed('radish');
    const choice = { crop, method: methodOf(crop, 'direct-sow') };
    const [own] = run('radish', 'direct-sow', '2027-04-20', 1, 14, null).sowings;
    const when = { from: '2027-06-10', to: '2027-06-10' };
    const first = {
      plan: { ...own?.plan, firstHarvest: when },
      pinned: [{ stage: 'firstHarvest' as const, sooner: 0 }],
    };
    const options = { firstSow: '2027-04-20', count: 2, intervalDays: 14, warmth, first };
    const { sowings } = successionPlan(choice, frost, options);
    expect(sowings[0]).toMatchObject(first);
    expect(pickedOn(sowings[1]?.plan ?? {})).toBe('2027-06-24');
  });

  it('counts what is raised in pots from when it is planted out', () => {
    const { sowings } = run('lettuce-hearting', 'indoor-sow', '2027-03-10', 4, 14);
    const picked = gaps(sowings.map(({ plan }) => pickedOn(plan)));
    expect(picked).toEqual([14, 14, 14]);
  });

  it('stops where the season does', () => {
    const { sowings, lastSowDate, stoppedBySeason } = run(
      'beetroot',
      'direct-sow',
      '2027-04-15',
      12,
      14,
    );
    expect(stoppedBySeason).toBe(true);
    expect(sowings.every(({ date }) => date <= lastSowDate)).toBe(true);
  });

  it('goes by days where nobody knows the warmth', () => {
    const { sowings } = run('radish', 'direct-sow', '2027-03-20', 4, 14, null);
    expect(gaps(sowings.map(({ date }) => date))).toEqual([14, 14, 14]);
    expect(sowings.every(({ pinned }) => pinned.length === 0)).toBe(true);
  });

  it('stores pickings that stay where they are when the plan is read again', () => {
    const { crop, sowings } = run('radish', 'direct-sow', '2027-03-20', 5, 14);
    for (const { plan, pinned } of sowings) {
      const stored = { plan, pinned, actual: {}, methodId: 'direct-sow' as const };
      const again = asPlanned(stored, { crop, frost, today: '2027-01-01' });
      expect(again.firstHarvest).toEqual(plan.firstHarvest);
      expect(again.lastHarvest).toEqual(plan.lastHarvest);
    }
  });
});

describe('a harvest that is shifted', () => {
  const crop = cropNamed('lettuce-hearting');
  const ctx = { crop, frost, today: '2027-01-01' };
  const [first] = run('lettuce-hearting', 'direct-sow', '2027-03-27', 3, 14).sowings;
  const stored = {
    plan: first?.plan ?? {},
    pinned: first?.pinned ?? [],
    actual: {},
    methodId: 'direct-sow' as const,
  };
  const picked = (planting: Parameters<typeof asPlanned>[0]) =>
    pickedOn(asPlanned(planting, ctx)) as ISODate;
  const sownFrom = (from: ISODate) =>
    editWindow(stored, 'sowDirect', { from, to: addDays(from, 6) }, ctx);

  it('is no date that somebody set', () => {
    expect(first?.pinned).toMatchObject([{ stage: 'firstHarvest', shiftDays: expect.any(Number) }]);
    expect(expectationOf(stored, ctx).get('firstHarvest')?.pinned).toBe(false);
  });

  it('moves with the sowing, and is forgotten once that is in another part of the year', () => {
    const later = { ...stored, ...sownFrom('2027-04-06') };
    expect(daysBetween(picked(stored), picked(later))).toBe(10);
    const summer = { ...stored, ...sownFrom('2027-06-20') };
    expect(picked(summer)).toBe(picked({ ...summer, pinned: [] }));
  });

  it('gives way to a day that somebody chooses', () => {
    const when = { from: '2027-07-20', to: '2027-07-20' };
    const chosen = editWindow(stored, 'firstHarvest', when, ctx);
    expect(asPlanned({ ...stored, ...chosen }, ctx).firstHarvest).toEqual(when);
    expect(expectationOf({ ...stored, ...chosen }, ctx).get('firstHarvest')?.pinned).toBe(true);
    const moved = editWindow({ ...stored, ...chosen }, 'firstHarvest', when, ctx);
    expect(moved.pinned).toHaveLength(2);
    const reset = resetWindow({ ...stored, ...moved }, 'firstHarvest', ctx);
    expect(reset).toEqual({ plan: stored.plan, pinned: stored.pinned });
  });

  it('ends with the first frost for a tender crop, however cold it is before that', () => {
    const beans = cropNamed('dwarf-french-bean');
    const method = methodOf(beans, 'direct-sow');
    const sown = { from: '2027-07-30', to: '2027-07-30' };
    const shift = { stage: 'firstHarvest' as const, sooner: 0, shiftDays: 25, start: sown.from };
    const plan = planFrom({ crop: beans, method }, sown, frost);
    const due = asPlanned(
      { plan, pinned: [shift], actual: {}, methodId: 'direct-sow' },
      { crop: beans, frost, today: '2027-07-01' },
    );
    const before = asPlanned(
      { plan, pinned: [], actual: {}, methodId: 'direct-sow' },
      { crop: beans, frost, today: '2027-07-01' },
    );
    expect((due.firstHarvest?.from ?? '') > (before.firstHarvest?.from ?? '')).toBe(true);
    expect(due.lastHarvest?.to).toBe(before.lastHarvest?.to);
  });
});

describe('how long a crop takes from another day', () => {
  const growing = { baseC: 4 };
  it('takes fewer days from June than from March, within bounds, and as many from the same day', () => {
    const from = (to: ISODate) => warmth?.sameFrom('2027-04-15', 60, to, growing) ?? 0;
    expect(from('2027-04-15')).toBe(60);
    expect(from('2027-06-15')).toBeLessThan(60);
    expect(from('2027-06-15')).toBeGreaterThanOrEqual(45);
    expect(from('2027-03-01')).toBeGreaterThan(60);
    expect(from('2027-10-15')).toBeLessThanOrEqual(90);
  });
});
