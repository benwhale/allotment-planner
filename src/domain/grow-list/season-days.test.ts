import { describe, expect, it } from 'vitest';
import { dayFor, dayOf, partOf, SEASON_PARTS } from './season-days';

describe('the four days of a season', () => {
  it('are in its spring, its summer, its autumn and the winter after it', () => {
    expect(SEASON_PARTS.map((part) => dayOf(part, 2027))).toEqual([
      '2027-04-20',
      '2027-07-10',
      '2027-10-05',
      '2028-01-10',
    ]);
  });

  it('belong to their own part', () => {
    for (const part of SEASON_PARTS) expect(partOf(dayOf(part, 2027), 2027)).toBe(part);
  });

  it('go by the month, with December in the winter that has begun', () => {
    expect(partOf('2027-03-01', 2027)).toBe('spring');
    expect(partOf('2027-08-31', 2027)).toBe('summer');
    expect(partOf('2027-11-30', 2027)).toBe('autumn');
    expect(partOf('2027-12-01', 2027)).toBe('winter');
    expect(partOf('2028-02-29', 2027)).toBe('winter');
  });

  it('leaves out what is before the season or after it', () => {
    expect(partOf('2027-02-28', 2027)).toBeNull();
    expect(partOf('2028-03-01', 2027)).toBeNull();
    expect(partOf('2026-12-24', 2027)).toBeNull();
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
});
