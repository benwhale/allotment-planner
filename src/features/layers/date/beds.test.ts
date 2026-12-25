import { describe, expect, it } from 'vitest';
import { leek, lettuce, rhubarb, runnerBean } from '@/domain/schedule/test-crops';
import type { Tree } from '@/domain/types';
import { testBed } from '@/test/growing';
import { aGrown } from '../model/test-grown';
import { emptyOn, isThereOn, spanOf } from './beds';

const today = '2027-08-01';
const lettuces = aGrown(
  lettuce,
  { id: 'lettuces', bedId: 'one', actual: { sowDirect: '2027-03-20', clear: '2027-07-01' } },
  today,
);
const beans = aGrown(
  runnerBean,
  { id: 'beans', bedId: 'two', actual: { sowDirect: '2027-05-20' } },
  today,
);
const crowns = aGrown(rhubarb, { bedId: 'three', actual: { plantOut: '2024-11-20' } }, today);

describe('what is in the beds on a day', () => {
  it('is there from the day it went in until the day it came out', () => {
    const there = ['2027-03-19', '2027-03-20', '2027-06-30', '2027-07-01'].map((day) =>
      isThereOn(lettuces, day),
    );
    expect(there).toEqual([false, true, true, false]);
    expect(isThereOn(crowns, '2035-01-01')).toBe(true);
    expect(isThereOn(aGrown(leek, { bedId: null }, '2027-01-10'), '2027-01-10')).toBe(false);
  });

  it('leaves the other beds empty, but not one with a tree', () => {
    const beds = ['one', 'two', 'three', 'four'].map((id, i) =>
      testBed(id, { shape: { type: 'rect', x: i * 400, y: 0, w: 300, h: 120 } }),
    );
    const trees = [{ x: 1300, y: 60 } as Tree]; // in the fourth
    const empty = (day: string, plot = { beds, trees }) =>
      emptyOn(plot, [lettuces, beans, crowns], day);
    expect(empty('2027-06-01')).toBe(0);
    expect(empty('2027-07-15')).toBe(1);
    expect(empty('2027-01-01')).toBe(2);
    expect(empty('2027-01-01', { beds, trees: [] })).toBe(3);
  });
});

describe('the years that there is anything to see of', () => {
  it('go from the first thing on record to the next year', () => {
    expect(spanOf([lettuces, crowns], [{ date: '2025-11-20' }], today)).toEqual({
      since: '2024-11-20',
      years: [2024, 2028],
    });
    expect(spanOf([lettuces], [{ date: '2025-11-20' }], today)).toEqual({
      since: '2025-11-20',
      years: [2025, 2028],
    });
  });

  it('go on for as long as there is a plan', () => {
    const later = aGrown(
      runnerBean,
      { plan: { sowDirect: { from: '2030-05-20', to: '2030-05-20' } } },
      today,
    );
    expect(spanOf([later], [], today)).toEqual({ since: null, years: [2027, 2030] });
  });

  it('are this one and the next on an empty plot', () => {
    expect(spanOf([], [], today)).toEqual({ since: null, years: [2027, 2028] });
  });
});
