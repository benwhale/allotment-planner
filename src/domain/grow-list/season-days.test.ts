import { describe, expect, it } from 'vitest';
import { dayFor, dayOf, SEASON_PARTS } from './season-days';

describe('the four days of a season', () => {
  it('are in its spring, its summer, its autumn and its winter', () => {
    expect(SEASON_PARTS.map((part) => dayOf(part, 2027))).toEqual([
      '2027-04-20',
      '2027-07-10',
      '2027-10-05',
      '2027-12-10',
    ]);
  });
});

describe('the day to show a crop on', () => {
  const leeks = { from: '2027-06-10', until: '2028-03-01' };

  it('stays the same while the crop is in the ground', () => {
    expect(dayFor(leeks, 2027, '2028-01-10')).toBe('2028-01-10');
    expect(dayFor(leeks, 2027, '2027-08-01')).toBe('2027-08-01');
  });

  it('goes to the first of the four on which it is there', () => {
    expect(dayFor(leeks, 2027, '2027-04-20')).toBe('2027-07-10');
    expect(dayFor({ from: '2026-10-20', until: '2027-07-10' }, 2027, '2027-07-10')).toBe(
      '2027-04-20',
    );
  });

  it('knows what has always been there, and what stays', () => {
    expect(dayFor({ from: null, until: null }, 2027, '2027-04-20')).toBe('2027-04-20');
    expect(dayFor({ from: '2028-03-20', until: null }, 2027, '2027-04-20')).toBe('2028-03-20');
  });

  it('is in the middle of the time of a crop that none of the four sees', () => {
    expect(dayFor({ from: '2027-05-01', until: '2027-06-10' }, 2027, '2027-04-20')).toBe(
      '2027-05-21',
    );
  });

  it('stays in that year for a crop from the autumn before', () => {
    expect(dayFor({ from: '2026-09-01', until: '2027-03-01' }, 2027, '2027-07-10')).toBe(
      '2027-01-30',
    );
  });
});
