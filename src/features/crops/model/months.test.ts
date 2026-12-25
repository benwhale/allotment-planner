import { describe, expect, it } from 'vitest';
import { spellsOf } from '@/domain/reasons';
import { datesOf, monthsOf } from './months';

describe('months', () => {
  it('become dates from the first day to the last', () => {
    expect(datesOf([2, 2])).toEqual(['02-01', '02-28']);
    expect(datesOf([11, 1])).toEqual(['11-01', '01-31']);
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
});
