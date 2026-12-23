import { describe, expect, it } from 'vitest';
import { addDays } from '../dates';
import type { ClimateStats, WeatherDay } from '../types';
import {
  conditionsOf,
  lastUsefulRain,
  rainAhead,
  rainBetween,
  soilTemperature,
  usualTemperature,
} from '.';

const aDay = (date: string, over: Partial<WeatherDay> = {}): WeatherDay => ({
  key: `sample:${date}`,
  date,
  kind: 'forecast',
  rainMm: 0,
  et0Mm: 2,
  tMinC: 8,
  tMaxC: 15,
  fetchedAt: 0,
  ...over,
});
const hours = (rain: Record<number, number>) => Array.from({ length: 24 }, (_, h) => rain[h] ?? 0);

describe('rain so far', () => {
  const days = [
    aDay('2027-06-01', { rainMm: 6.25 }),
    aDay('2027-06-02', { rainMm: 1.9 }),
    aDay('2027-06-03', { rainMm: 0.2 }),
    aDay('2027-06-04', { rainMm: 8 }),
  ];
  it('adds up a stretch of days, both ends included', () => {
    expect(rainBetween(days, '2027-06-01', '2027-06-03')).toBe(8.4);
    expect(rainBetween(days, '2027-07-01', '2027-07-03')).toBe(0);
  });
  it('finds the last day that watered the roots', () => {
    expect(lastUsefulRain(days, '2027-06-04')).toEqual({
      date: '2027-06-01',
      mm: 6.25,
      daysAgo: 3,
    });
    expect(lastUsefulRain(days, '2027-06-01')).toBeNull();
  });
});

describe('rainAhead', () => {
  const days = [
    aDay('2027-06-01', { rainMm: 10, rainProb: 90, rainByHourMm: hours({ 8: 9, 20: 1 }) }),
    aDay('2027-06-02', { rainMm: 3, rainProb: 60, rainByHourMm: hours({ 3: 3 }) }),
    aDay('2027-06-03', { rainMm: 5, rainProb: 40, rainByHourMm: hours({ 10: 2, 18: 3 }) }),
  ];

  it('leaves out rain that already fell today', () => {
    expect(rainAhead(days, { date: '2027-06-01', hour: 12 }, 12)).toEqual({
      mm: 1,
      probPct: 90,
      startsAt: { date: '2027-06-01', hour: 20 },
      wettest: '2027-06-01',
      hoursKnown: 12,
    });
  });
  it('counts the hour that is under way', () => {
    expect(rainAhead(days, { date: '2027-06-01', hour: 8 }, 1).mm).toBe(9);
    expect(rainAhead(days, { date: '2027-06-01', hour: 9 }, 1).mm).toBe(0);
  });
  it('covers 48 hours over three dates', () => {
    expect(rainAhead(days, { date: '2027-06-01', hour: 12 })).toMatchObject({
      mm: 6,
      wettest: '2027-06-02',
      hoursKnown: 48,
    });
  });
  it("does not repeat today's chance of rain once the rain is over", () => {
    const dry = [days[0] ?? aDay('2027-06-01'), aDay('2027-06-02', { rainProb: 5 })];
    expect(rainAhead(dry, { date: '2027-06-01', hour: 21 }, 24)).toEqual({
      mm: 0,
      hoursKnown: 24,
    });
  });
  it('spreads the daily total where there are no hours, and says how much is known', () => {
    const plain = [aDay('2027-06-01', { rainMm: 12 })];
    expect(rainAhead(plain, { date: '2027-06-01', hour: 18 })).toEqual({
      mm: 3,
      wettest: '2027-06-01',
      hoursKnown: 6,
    });
    expect(rainAhead([], { date: '2027-06-01', hour: 18 })).toEqual({ mm: 0, hoursKnown: 0 });
  });
});

describe('conditionsOf', () => {
  it('names the weather', () => {
    expect(conditionsOf(aDay('2027-06-01', { weatherCode: 63, rainMm: 8, sunHours: 1 }))).toBe(
      'rain',
    );
    expect(conditionsOf(aDay('2027-06-01', { weatherCode: 81, rainMm: 3, sunHours: 7 }))).toBe(
      'showers',
    );
    expect(conditionsOf(aDay('2027-01-01', { weatherCode: 73, rainMm: 2 }))).toBe('snow');
    expect(conditionsOf(aDay('2027-06-01', { weatherCode: 95, rainMm: 0.1 }))).toBe('thunder');
    expect(conditionsOf(aDay('2027-01-01', { weatherCode: 45, sunHours: 0 }))).toBe('fog');
  });
  it('is not fooled by one cloudy hour or a trace of drizzle', () => {
    expect(conditionsOf(aDay('2027-06-01', { weatherCode: 3, sunHours: 12 }))).toBe('sunny');
    expect(conditionsOf(aDay('2027-06-01', { weatherCode: 51, rainMm: 0.1, sunHours: 4 }))).toBe(
      'bright',
    );
    expect(conditionsOf(aDay('2027-06-01', { weatherCode: 51, rainMm: 0.1 }))).toBe('cloudy');
  });
  it('manages without a code', () => {
    expect(conditionsOf(aDay('2027-06-01', { rainMm: 4 }))).toBe('rain');
    expect(conditionsOf(aDay('2027-06-01', { sunHours: 8 }))).toBe('sunny');
    expect(conditionsOf(aDay('2027-06-01'))).toBe('cloudy');
  });
});

describe('soilTemperature', () => {
  it('averages the last five mornings and finds the coldest of the next five', () => {
    const days = Array.from({ length: 12 }, (_, n) =>
      aDay(addDays('2027-04-01', n), { soilTemp6cmC: 6 + n * 0.5 }),
    );
    expect(soilTemperature(days, '2027-04-06')).toEqual({ recentC: 7.5, coldestAheadC: 9 });
    expect(soilTemperature(days, '2027-04-12')).toEqual({ recentC: 10.5, coldestAheadC: null });
    expect(soilTemperature([aDay('2027-04-06')], '2027-04-06')).toBeNull();
  });
});

describe('usualTemperature', () => {
  const months = [4, 4, 6, 8, 11, 14, 16, 16, 13, 10, 6, 5];
  const stats: ClimateStats = {
    key: 'sample',
    computedAt: 0,
    years: 30,
    lastFrostDoy: [],
    firstFrostDoy: [],
    lastGrassFrostDoy: [],
    normals: { tMinC: months, tMaxC: months.map((m) => m + 7), rainMm: months, et0Mm: months },
  };
  it('gives the monthly mean in the middle of a month and a blend between', () => {
    expect(usualTemperature(stats, '2027-04-15')).toEqual({ tMinC: 8, tMaxC: 15 });
    expect(usualTemperature(stats, '2027-04-30')).toEqual({ tMinC: 9.5, tMaxC: 16.5 });
  });
  it('runs over new year', () => {
    expect(usualTemperature(stats, '2026-12-31')?.tMinC).toBe(4.5);
    expect(usualTemperature(stats, '2027-01-01')?.tMinC).toBe(4.5);
    expect(usualTemperature(null, '2027-01-01')).toBeNull();
  });
});
