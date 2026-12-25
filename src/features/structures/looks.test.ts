import { expect, it } from 'vitest';
import type { ButtDay } from '@/domain/water';
import { buttLook } from './looks';

const TODAY = '2026-06-15';
const day = (date: string, levelL: number): ButtDay => ({
  date,
  when: date === TODAY ? 'today' : 'forecast',
  levelL,
  caughtL: 0,
  drawnL: 0,
});
const level = {
  levelL: 104,
  capacityL: 200,
  series: [day(TODAY, 104), day('2026-06-17', 199)],
};

it('shows how full a butt is on the date of the map', () => {
  expect(buttLook(level, TODAY, TODAY)).toEqual({ levelL: 104, spoken: ['half full'] });
  expect(buttLook(level, '2026-06-17', TODAY)).toEqual({ levelL: 199, spoken: ['full'] });
});

it('draws no level on a day that nobody knows about', () => {
  expect(buttLook(level, '2026-12-25', TODAY)).toEqual({ levelL: null });
  // Without any weather, only today is known.
  const byRecords = { ...level, series: [] };
  expect(buttLook(byRecords, TODAY, TODAY)).toMatchObject({ levelL: 104 });
  expect(buttLook(byRecords, '2026-06-17', TODAY)).toEqual({ levelL: null });
});
