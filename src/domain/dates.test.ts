import { describe, expect, it } from 'vitest';
import {
  addDays,
  addWeeks,
  dateInZone,
  dayOfYear,
  daysBetween,
  inYearlyWindow,
  monthsIn,
  onYear,
} from './dates';
import { MonthDaySchema } from './types';

describe('dates', () => {
  it('adds days across months, years and clock changes', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addWeeks('2027-05-15', -6)).toBe('2027-04-03');
  });

  it('counts days with a sign', () => {
    expect(daysBetween('2027-03-20', '2027-04-03')).toBe(14);
    expect(daysBetween('2027-04-03', '2027-03-20')).toBe(-14);
  });

  it('gives the date where the plot is', () => {
    const lateEvening = Date.UTC(2027, 5, 30, 23, 30);
    expect(dateInZone(lateEvening)).toBe('2027-07-01'); // British Summer Time
    expect(dateInZone(lateEvening, 'UTC')).toBe('2027-06-30');
    expect(dateInZone(Date.UTC(2027, 0, 1, 0, 10))).toBe('2027-01-01');
  });

  it('places month-days in a year', () => {
    expect(onYear('02-29', 2027)).toBe('2027-02-28');
    expect(onYear('02-29', 2028)).toBe('2028-02-29');
    expect(dayOfYear('2027-12-31')).toBe(365);
  });

  it('handles windows that run over new year', () => {
    expect(inYearlyWindow('2027-01-10', ['11-01', '02-28'])).toBe(true);
    expect(inYearlyWindow('2027-06-10', ['11-01', '02-28'])).toBe(false);
    expect(inYearlyWindow('2027-04-01', ['04-01', '07-31'])).toBe(true);
  });

  it('names the months of a window as a seed packet would, less a few days at either end', () => {
    expect(monthsIn({ from: '2027-02-27', to: '2027-05-03' })).toEqual([3, 4]);
    expect(monthsIn({ from: '2027-11-10', to: '2028-02-20' })).toEqual([11, 12, 1, 2]);
    expect(monthsIn({ from: '2027-05-28', to: '2027-06-06' })).toEqual([6]);
    expect(monthsIn({ from: '2027-05-20', to: '2028-06-10' })).toHaveLength(12);
    expect(monthsIn(undefined)).toEqual([]);
  });

  it('validates month-days', () => {
    expect(MonthDaySchema.safeParse('02-29').success).toBe(true);
    for (const bad of ['02-30', '04-31', '13-01', '1-1', '00-10']) {
      expect(MonthDaySchema.safeParse(bad).success).toBe(false);
    }
  });
});
