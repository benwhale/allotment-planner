import { describe, expect, it } from 'vitest';
import { datesOf, monthsIn, monthsOf, monthWords, spellsOf } from './months';

describe('months', () => {
  it('that follow one another make a spell, over the new year too', () => {
    expect(spellsOf([3, 4, 5])).toEqual([[3, 5]]);
    expect(spellsOf([12, 1, 11, 5])).toEqual([
      [5, 5],
      [11, 1],
    ]);
    expect(spellsOf([])).toEqual([]);
    expect(spellsOf([7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6])).toEqual([[1, 12]]);
  });

  it('become dates from the first day to the last', () => {
    expect(datesOf([2, 2])).toEqual(['02-01', '02-28']);
    expect(datesOf([11, 1])).toEqual(['11-01', '01-31']);
  });

  it('of a window leave out a few days at either end', () => {
    expect(monthsIn({ from: '2027-02-27', to: '2027-05-03' })).toEqual([3, 4]);
    expect(monthsIn({ from: '2027-11-10', to: '2028-02-20' })).toEqual([11, 12, 1, 2]);
    expect(monthsIn({ from: '2027-05-28', to: '2027-06-06' })).toEqual([6]);
    expect(monthsIn({ from: '2027-05-20', to: '2028-06-10' })).toHaveLength(12);
  });

  it('go to dates and back', () => {
    for (const spell of [
      [1, 1],
      [2, 2],
      [3, 5],
      [11, 2],
      [9, 8],
    ] as [number, number][]) {
      expect(spellsOf(monthsOf(datesOf(spell)))).toEqual(spell[1] === 8 ? [[1, 12]] : [spell]);
    }
  });

  it('read as a packet would say them', () => {
    expect(monthWords([6, 7, 8])).toBe('June to August');
    expect(monthWords([3, 8, 9])).toBe('March, and August to September');
    expect(monthWords([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])).toBe('all year');
  });
});
