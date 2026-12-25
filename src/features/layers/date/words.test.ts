import { describe, expect, it } from 'vitest';
import { type DayFacts, dayFlag, daySentence, daySpoken, dayTitle, shortDayTitle } from './words';

const today = '2026-12-25';
const [before, after] = ['2026-05-03', '2027-09-10'];

describe('the day in words', () => {
  it('is in full in the title bar, or short where there is little room', () => {
    const said = [today, before, after].map((day) => [
      dayTitle(day, today),
      shortDayTitle(day, today),
    ]);
    expect(said).toEqual([
      ['Today, 25 December', 'Today, 25 Dec'],
      ['3 May 2026', '3 May 2026'],
      ['10 September 2027', '10 Sep 2027'],
    ]);
  });

  it('says on the flag whether the plot is as it was logged, or as it is planned', () => {
    const said = [today, before, after].map((day) => [dayFlag(day, today), daySpoken(day, today)]);
    expect(said).toEqual([
      ['Today, 25 Dec', 'Today, 25 December 2026'],
      ['Logged, 3 May', '3 May 2026, what was logged'],
      ['Plan, 10 Sep', '10 September 2027, the plan'],
    ]);
  });
});

describe('the sentence under it', () => {
  const said = (date: string, over: Partial<DayFacts> = {}) =>
    daySentence({ date, today, beds: 9, empty: 2, isBeforeRecords: false, frost: null, ...over });

  it('says what to do on today', () => {
    expect(said(today, { frost: 'Frost is likely.' })).toBe('Drag the flag, or tap a month.');
  });

  it('counts the empty beds, and warns of frost to come', () => {
    expect(said(after)).toBe('2 of 9 beds are empty.');
    expect(said(after, { empty: 1, frost: 'Frost may still come.' })).toBe(
      '1 of 9 beds is empty. Frost may still come.',
    );
    expect(said(after, { empty: 0 })).toBe('No bed is empty.');
    expect(said(after, { empty: 9 })).toBe('Every bed is empty.');
  });

  it('says what was, and nothing about the frost of the past', () => {
    expect(said(before, { frost: 'Frost may still come.' })).toBe('2 of 9 beds were empty.');
    expect(said(before, { empty: 1 })).toBe('1 of 9 beds was empty.');
    expect(said(before, { isBeforeRecords: true })).toBe('Nothing was logged then.');
  });

  it('says so of a plot without beds', () => {
    expect(said(after, { beds: 0, empty: 0 })).toBe('There are no beds yet.');
  });
});
