import { describe, expect, it } from 'vitest';
import { kale, leek, lettuce, rhubarb, runnerBean, strawberry } from '@/domain/schedule/test-crops';
import type { DateWindow } from '@/domain/types';
import { type Picking, pickingOf, pickingOn, pickingShort, pickingWords } from './picking';
import { aGrown } from './test-grown';

const ripe = (noun: string, from: string, to: string): Picking => ({ noun, season: { from, to } });

describe('when a crop is ready', () => {
  const beans = (date: string) =>
    pickingOf(aGrown(runnerBean, { actual: { sowDirect: '2027-05-20' } }, '2027-06-01'), date);

  it('is from the first day that it may be to the last picking', () => {
    const season = beans('2027-06-01')?.season as DateWindow;
    expect(beans('2027-06-01')?.noun).toBe('runner beans');
    expect(season.from).toBe('2027-08-08'); // 80 days
    expect(season.to > '2027-10-01').toBe(true);
    // It is the same season for as long as it lasts, and then it is over.
    expect(beans(season.to)?.season).toEqual(season);
    expect(beans('2027-12-01')).toBeNull();
  });

  it('ends when the crop is to be cleared, or was', () => {
    const cleared = aGrown(
      runnerBean,
      { actual: { sowDirect: '2027-05-20', clear: '2027-08-20' } },
      '2027-09-01',
    );
    expect(pickingOf(cleared, '2027-08-10')?.season).toEqual({
      from: '2027-08-08',
      to: '2027-08-19',
    });
    expect(pickingOf(cleared, '2027-08-20')).toBeNull();
  });

  it('comes round every year for what stays', () => {
    const crowns = aGrown(rhubarb, { actual: { plantOut: '2024-11-20' } }, '2026-12-25');
    expect(pickingOf(crowns, '2026-12-25')?.season).toEqual({
      from: '2027-04-01',
      to: '2027-07-15',
    });
    expect(pickingOf(crowns, '2027-05-01')?.season.from).toBe('2027-04-01');
    expect(pickingOf(crowns, '2027-07-16')?.season.from).toBe('2028-04-01');
  });

  it('never comes for one that failed', () => {
    const grown = aGrown(lettuce, { actual: { sowDirect: '2027-04-20' } });
    const failed = { ...grown, planting: { ...grown.planting, failed: true } };
    expect(pickingOf(grown, '2027-06-01')).not.toBeNull();
    expect(pickingOf(failed, '2027-06-01')).toBeNull();
  });
});

describe('what a bed has to pick', () => {
  const leeks = ripe('leeks', '2027-10-20', '2028-02-10');
  const kales = ripe('kale', '2027-09-01', '2028-04-15');
  const fruit = ripe('strawberries', '2027-06-05', '2027-07-10');

  it('is what comes first, and all that is ready now', () => {
    const all = [leeks, kales, fruit];
    expect(pickingOn(all, '2027-05-20')).toEqual({
      when: 'soon',
      from: '2027-06-05',
      nouns: ['strawberries'],
    });
    expect(pickingOn([leeks, kales], '2027-11-01')).toEqual({
      when: 'now',
      from: '2027-09-01',
      nouns: ['kale', 'leeks'],
    });
    expect(pickingOn(all, '2027-03-01')).toMatchObject({ when: 'later', nouns: ['strawberries'] });
  });

  it('is nothing when all of it is more than a year off', () => {
    expect(pickingOn([], '2027-05-01')).toBeNull();
    expect(pickingOn([ripe('asparagus', '2029-04-20', '2029-06-20')], '2027-05-01')).toBeNull();
  });

  it('is told in a word on a plate, and in a line in the list', () => {
    const told = (date: string, ...all: Picking[]) => {
      const picking = pickingOn(all, date);
      return [picking && pickingShort(picking, date), pickingWords(picking, date)];
    };
    expect(told('2027-11-01', leeks, kales)).toEqual(['Now', 'Kale and leeks now']);
    expect(told('2027-05-14', fruit)).toEqual(['3 wks', 'Strawberries in about 3 weeks']);
    expect(told('2027-06-03', fruit)).toEqual(['1 wk', 'Strawberries in about 1 week']);
    expect(told('2027-01-10', fruit)).toEqual(['Jun', 'Strawberries from early Jun']);
    expect(told('2027-01-10')).toEqual([null, 'Nothing to pick in the year ahead']);
  });
});

it('takes a crop by the name it has in a sentence', () => {
  const at = '2027-01-10';
  const nouns = [leek, kale, strawberry].map((crop) => pickingOf(aGrown(crop), at)?.noun);
  expect(nouns).toEqual(['leeks', 'kale', 'strawberries']);
});
