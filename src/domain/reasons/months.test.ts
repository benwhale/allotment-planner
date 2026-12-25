import { describe, expect, it } from 'vitest';
import { inMonths, monthWords, spellsOf } from './months';

const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

describe('months', () => {
  it('that follow one another make a spell, over the new year too', () => {
    expect(spellsOf([3, 4, 5])).toEqual([[3, 5]]);
    expect(spellsOf([12, 1, 11, 5])).toEqual([
      [5, 5],
      [11, 1],
    ]);
    expect(spellsOf([])).toEqual([]);
    expect(spellsOf([...ALL].reverse())).toEqual([[1, 12]]);
  });

  it('read as a packet would say them', () => {
    expect(monthWords([6, 7, 8])).toBe('June to August');
    expect(monthWords([3, 8, 9])).toBe('March, and August to September');
    expect(monthWords(ALL)).toBe('all year');
  });

  it('go on in the middle of a sentence', () => {
    expect(inMonths([5, 5])).toBe('in May');
    expect(inMonths([11, 1])).toBe('from November to January');
    expect(inMonths([1, 12])).toBe('all year');
  });
});
