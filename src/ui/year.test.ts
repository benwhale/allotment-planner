import { describe, expect, it } from 'vitest';
import { addDays, daysBetween } from '../domain/dates';
import { alongYear, dayAtShare, nearestWeek, shareOfYear, weekOfYear, yearSpans } from './year';

describe('a window on the line of a year', () => {
  const span = (from: string, to: string) =>
    yearSpans({ from, to }).map((ends) => ends.map((share) => Math.round(share * 1200) / 100));

  it('gives each month the same room, and counts the last day in full', () => {
    expect(span('2026-02-01', '2026-02-28')).toEqual([[1, 2]]);
    expect(span('2026-03-16', '2026-04-15')).toEqual([[2.48, 3.5]]);
  });

  it('ends at the end of December, and carries on in January', () => {
    expect(span('2026-10-01', '2026-12-31')).toEqual([[9, 12]]);
    expect(span('2026-11-01', '2027-02-28')).toEqual([
      [0, 2],
      [10, 12],
    ]);
  });

  it('is full for a window of a year or more', () => {
    expect(span('2026-04-01', '2027-04-01')).toEqual([[0, 12]]);
  });
});

describe('a day on the line of a year', () => {
  it('is found again at its own place, on every day of a common and of a leap year', () => {
    for (const year of [2027, 2028]) {
      const days = Array.from({ length: year === 2028 ? 366 : 365 }, (_, i) =>
        addDays(`${year}-01-01`, i),
      );
      expect(days.map((day) => dayAtShare(year, shareOfYear(day) + 1e-9))).toEqual(days);
    }
  });

  it('is the first or the last of the year beyond either end', () => {
    expect([dayAtShare(2027, -0.2), dayAtShare(2027, 1), dayAtShare(2027, 3)]).toEqual([
      '2027-01-01',
      '2027-12-31',
      '2027-12-31',
    ]);
  });
});

describe('the days to choose from', () => {
  it('are whole weeks from today, in the same year and as near as can be', () => {
    for (const today of ['2026-12-25', '2026-12-31', '2027-01-01', '2028-02-29']) {
      for (let day = '2026-01-01'; day < '2029-01-01'; day = addDays(day, 1)) {
        const near = nearestWeek(day, today);
        expect(near.slice(0, 4)).toBe(day.slice(0, 4));
        expect(daysBetween(today, near) % 7).toBeCloseTo(0);
        expect(Math.abs(daysBetween(day, near))).toBeLessThan(7);
      }
    }
  });

  it('are counted from the first of the year', () => {
    expect(weekOfYear('2027-01-01', '2026-12-25')).toEqual({ first: '2027-01-01', week: 0 });
    expect(weekOfYear('2027-12-31', '2026-12-25')).toEqual({ first: '2027-01-01', week: 52 });
    expect(weekOfYear('2026-12-25', '2026-12-25')).toEqual({ first: '2026-01-02', week: 51 });
  });
});

describe('a day along a year that is not its own', () => {
  it('lies before it or after it', () => {
    expect(alongYear('2027-07-01', 2027)).toBe(0.5);
    expect(alongYear('2026-07-01', 2027)).toBe(-0.5);
    expect(alongYear('2028-01-01', 2027)).toBe(1);
  });
});
