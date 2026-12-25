import { describe, expect, it } from 'vitest';
import { addDays, dayOfYear } from '../dates';
import type { ClimateStats, WeatherDay } from '../types';
import {
  chanceOfFrostAfter,
  climateStats,
  type DailyClimate,
  frostDates,
  frostOutlook,
  frostRanges,
  nightLow,
  rollingLastFrost,
} from '.';
import history from './fixtures/daily-minimum-1996-2025.json';

const daily: DailyClimate[] = history.values.map((v, n) => ({
  date: addDays(history.from, n),
  tMinC: v / 100,
}));
const thirtyYears = climateStats('sample', daily, 0);

const stats = (over: Partial<ClimateStats> = {}): ClimateStats => ({
  key: 'sample',
  computedAt: 0,
  years: 4,
  lastFrostDoy: [90, 100, 110, 120],
  firstFrostDoy: [300, 310, 320, 330],
  lastGrassFrostDoy: [110, 120, 130, 140],
  ...over,
});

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
const daysFrom = (date: string, count: number, over: Partial<WeatherDay> = {}) =>
  Array.from({ length: count }, (_, n) => aDay(addDays(date, n), over));

describe('climateStats', () => {
  it('reproduces the 30-year figures in research 03 §4.2', () => {
    expect(thirtyYears.years).toBe(30);
    // The research worked in days of the real year, so leap years may move a date by one day.
    const ranges = frostRanges(thirtyYears, 'average', 2027);
    const near = (date: string | undefined, expected: string) =>
      expect(Math.abs(dayOfYear(date ?? '2027-01-01') - dayOfYear(expected))).toBeLessThanOrEqual(
        1,
      );
    near(ranges?.last.earliest, '2027-03-21');
    near(ranges?.last.early, '2027-03-30');
    near(ranges?.last.median, '2027-04-17');
    near(ranges?.last.late, '2027-05-05');
    near(ranges?.last.latest, '2027-05-17');
    near(ranges?.lastGrass.median, '2027-05-05');
    near(ranges?.lastGrass.late, '2027-05-19');
    near(ranges?.first.early, '2027-10-29');
    near(ranges?.first.median, '2027-11-16');
  });

  it('leaves out years with too few days, which would give a false frost date', () => {
    const partOf2026 = Array.from({ length: 60 }, (_, n) => ({
      date: addDays('2026-01-01', n),
      tMinC: -3,
    }));
    expect(climateStats('sample', [...daily, ...partOf2026], 0)).toEqual(thirtyYears);
  });

  it('records a year without frost as null', () => {
    const mild = Array.from({ length: 365 }, (_, n) => ({
      date: addDays('2025-01-01', n),
      tMinC: 1.5,
    }));
    expect(climateStats('sample', mild, 0)).toMatchObject({
      lastFrostDoy: [null],
      firstFrostDoy: [null],
      lastGrassFrostDoy: [212],
    });
  });

  it('gives monthly normals when every variable is present, with rain as a monthly total', () => {
    const full = Array.from({ length: 365 }, (_, n) => ({
      date: addDays('2025-01-01', n),
      tMinC: 4,
      tMaxC: 12,
      rainMm: 2,
      et0Mm: 1,
    }));
    const { normals } = climateStats('sample', full, 0);
    expect(normals?.tMinC).toEqual(Array(12).fill(4));
    expect(normals?.rainMm[0]).toBe(62);
    expect(normals?.et0Mm[3]).toBe(30);
    expect(thirtyYears.normals).toBeUndefined();
  });

  it('says how far a cool and a warm year are from usual, month by month', () => {
    // Five years, each a degree warmer than the one before, but for a February that never changes.
    const years = [2021, 2022, 2023, 2024, 2025].flatMap((year, i) =>
      Array.from({ length: 365 }, (_, n) => {
        const date = addDays(`${year}-01-01`, n);
        const warmth = date.slice(5, 7) === '02' ? 0 : i;
        return { date, tMinC: 4 + warmth, tMaxC: 12 + warmth, rainMm: 2, et0Mm: 1 };
      }),
    );
    const { normals } = climateStats('sample', years, 0);
    expect(normals?.tMinC.slice(0, 3)).toEqual([6, 4, 6]);
    expect(normals?.coolC?.slice(0, 3)).toEqual([-1, 0, -1]);
    expect(normals?.warmC?.slice(0, 3)).toEqual([1, 0, 1]);
  });
});

describe('frostRanges', () => {
  const some = stats({
    lastFrostDoy: [120, null, 90, 100],
    firstFrostDoy: [null, 330, null, 320],
  });

  it('lists the date of each year that had a frost, earliest first', () => {
    const ranges = frostRanges(some, 'average', 2027);
    expect(ranges?.years).toBe(4);
    expect(ranges?.last.dates).toEqual(['2027-03-31', '2027-04-10', '2027-04-30']);
    expect(ranges?.first.dates).toEqual(['2027-11-16', '2027-11-26']);
  });

  it('moves the date of every year for the microclimate', () => {
    const hollow = frostRanges(some, 'frost-pocket', 2027);
    expect(hollow?.last.dates).toEqual(['2027-04-12', '2027-04-22', '2027-05-12']);
    expect(hollow?.first.dates).toEqual(['2027-11-04', '2027-11-14']);
    const town = frostRanges(some, 'sheltered', 2027);
    expect(town?.last.dates).toEqual(['2027-03-25', '2027-04-04', '2027-04-24']);
    expect(town?.first.dates).toEqual(['2027-11-22', '2027-12-02']);
  });
});

describe('frostDates', () => {
  it('uses the median and the nine-years-in-ten dates', () => {
    expect(frostDates(thirtyYears, undefined, 2027)).toEqual({
      lastMedian: '2027-04-16',
      lastSafe: '2027-05-05',
      lastGrassSafe: '2027-05-18',
      firstSafe: '2027-10-14',
      firstMedian: '2027-11-16',
      source: 'computed',
      years: 30,
    });
  });

  it('moves the dates for the microclimate', () => {
    const average = frostDates(thirtyYears, { microclimate: 'average' }, 2027);
    const hollow = frostDates(thirtyYears, { microclimate: 'frost-pocket' }, 2027);
    const sheltered = frostDates(thirtyYears, { microclimate: 'sheltered' }, 2027);
    expect(hollow.lastSafe).toBe(addDays(average.lastSafe, 12));
    expect(hollow.firstMedian).toBe(addDays(average.firstMedian, -12));
    expect(sheltered.lastSafe).toBe(addDays(average.lastSafe, -6));
    expect(sheltered.firstMedian).toBe(addDays(average.firstMedian, 6));
  });

  it("lets the user's own date win for both safe dates", () => {
    const own = { microclimate: 'frost-pocket' as const, override: { lastFrost: '05-10' } };
    expect(frostDates(thirtyYears, own, 2027)).toMatchObject({
      lastMedian: '2027-04-28',
      lastSafe: '2027-05-10',
      lastGrassSafe: '2027-05-10',
      firstMedian: '2027-11-04',
      source: 'override',
    });
    const early = { microclimate: 'average' as const, override: { lastFrost: '04-01' } };
    expect(frostDates(thirtyYears, early, 2027).lastMedian).toBe('2027-04-01');
    const autumn = { microclimate: 'average' as const, override: { firstFrost: '10-20' } };
    expect(frostDates(thirtyYears, autumn, 2027)).toMatchObject({
      lastSafe: '2027-05-05',
      firstMedian: '2027-10-20',
      source: 'override',
    });
  });

  it('falls back to cautious UK dates until the history has loaded', () => {
    const dates = frostDates(null, undefined, 2027);
    expect(dates.source).toBe('default');
    expect(dates.years).toBeUndefined();
    expect(dates.lastMedian < dates.lastSafe && dates.lastSafe < dates.lastGrassSafe).toBe(true);
    expect(frostDates(stats({ years: 0, lastFrostDoy: [] }), undefined, 2027).source).toBe(
      'default',
    );
  });

  it('copes with years that had no frost', () => {
    const coast = stats({
      lastFrostDoy: [null, null, 60, 70],
      firstFrostDoy: [null, null, null, 350],
    });
    const dates = frostDates(coast, { microclimate: 'sheltered' }, 2027);
    expect(dates.lastMedian >= '2027-01-01').toBe(true);
    expect(dates.firstMedian).toBe('2027-12-31');
    const never = stats({ firstFrostDoy: [null, null, null] });
    expect(frostDates(never, undefined, 2027).firstSafe).toBe('2027-12-31');
  });
});

describe('chanceOfFrostAfter', () => {
  it('counts the years with a later last frost', () => {
    expect(chanceOfFrostAfter(stats(), 'average', '2027-04-15')).toBe(50); // day 105
    expect(chanceOfFrostAfter(stats(), 'average', '2027-05-01')).toBe(0); // day 121
    expect(chanceOfFrostAfter(stats(), 'frost-pocket', '2027-05-01')).toBe(50); // days 122, 132
    expect(chanceOfFrostAfter(null, 'average', '2027-04-15')).toBeNull();
  });
});

describe('frostOutlook', () => {
  const today = '2027-04-18';
  const tonight = '2027-04-19';
  const night = (minC: number, cloudPct?: number, windKmh?: number) => [
    aDay(tonight, {
      night: {
        minC,
        ...(cloudPct === undefined ? {} : { cloudPct }),
        ...(windKmh === undefined ? {} : { windKmh }),
      },
    }),
  ];
  const level = (days: WeatherDay[], options = {}) => frostOutlook(days, today, options)[0]?.level;

  it('grades a night by temperature, wind and cloud', () => {
    expect(level(night(0))).toBe('air-frost');
    expect(level(night(-2, 90, 30))).toBe('air-frost');
    expect(level(night(2, 80, 5))).toBe('ground-frost');
    expect(level(night(2))).toBe('ground-frost');
    expect(level(night(1.5, 80, 20))).toBe('ground-frost-possible');
    expect(level(night(3.8, 10, 4))).toBe('ground-frost-possible');
    expect(level(night(3.8, 60, 4))).toBeUndefined();
    expect(level(night(3.8, 10, 12))).toBeUndefined();
    expect(level(night(3.8))).toBeUndefined();
    expect(level(night(4.1, 0, 0))).toBeUndefined();
  });

  it('applies the microclimate to the forecast', () => {
    const cold = { frost: { microclimate: 'frost-pocket' as const } };
    expect(frostOutlook(night(2, 80, 20), today, cold)).toMatchObject([
      { level: 'air-frost', tMinC: 0, reasons: [{ kind: 'frost-risk', date: tonight, tMinC: 0 }] },
    ]);
    expect(level(night(0), { frost: { microclimate: 'sheltered' } })).toBe('ground-frost');
  });

  it('gives zero, not minus zero, for a night just below freezing', () => {
    expect(Object.is(frostOutlook(night(-0.04), today)[0]?.tMinC, 0)).toBe(true);
  });

  it("does not warn about this morning's frost once the morning is over", () => {
    const days = [aDay(today, { tMinC: -1 }), aDay(tonight)];
    expect(frostOutlook(days, today)).toEqual([]);
    expect(frostOutlook(days, today, { hour: 14 })).toEqual([]);
    expect(frostOutlook(days, today, { hour: 5 })).toMatchObject([{ date: today }]);
  });

  it('gives the low of any night, as cold as the plot is', () => {
    const day = aDay(tonight, { tMinC: -3, night: { minC: 7.04 } });
    expect(nightLow(day)).toBe(7);
    expect(nightLow(day, { microclimate: 'frost-pocket' })).toBe(5);
    expect(nightLow(aDay(tonight, { tMinC: -3 }))).toBe(-3);
  });

  it('prefers the night to the calendar day', () => {
    // The day's minimum came late in the evening, so it belongs to the next night.
    const days = [aDay(tonight, { tMinC: -1, night: { minC: 5 } })];
    expect(frostOutlook(days, today)).toEqual([]);
  });

  it('looks a week ahead, soonest first', () => {
    const days = daysFrom(today, 16, { tMinC: -1 }).reverse();
    const nights = frostOutlook(days, today);
    expect(nights.map((n) => n.date)).toEqual(
      Array.from({ length: 7 }, (_, n) => addDays(tonight, n)),
    );
    expect(frostOutlook(days, today, { nights: 3 })).toHaveLength(3);
  });
});

describe('rollingLastFrost', () => {
  it('points at frost in the forecast', () => {
    const days = daysFrom('2027-05-20', 16);
    days[3] = aDay('2027-05-23', { tMinC: 1 });
    expect(rollingLastFrost(thirtyYears, days, '2027-05-20')).toMatchObject({
      state: 'expected',
      clearUntil: '2027-05-22',
      next: { date: '2027-05-23', level: 'ground-frost' },
    });
  });

  it('gives the share of years with a later frost while spring goes on', () => {
    const march = rollingLastFrost(thirtyYears, daysFrom('2027-03-10', 16), '2027-03-10');
    expect(march).toMatchObject({ state: 'likely', clearUntil: '2027-03-17', chancePct: 100 });
    const april = rollingLastFrost(thirtyYears, daysFrom('2027-04-20', 16), '2027-04-20');
    expect(april.state).toBe('possible');
    expect(april.chancePct).toBeGreaterThan(0);
    expect(april.chancePct).toBeLessThan(50);
  });

  it('says probably over only past the safe date with a clear week ahead', () => {
    const today = '2027-05-06';
    const clear = daysFrom(today, 16);
    expect(rollingLastFrost(thirtyYears, clear, today).state).toBe('probably-over');
    expect(rollingLastFrost(thirtyYears, clear.slice(0, 5), today).state).toBe('possible');
    expect(rollingLastFrost(thirtyYears, [], today)).toMatchObject({ clearUntil: null });
    expect(rollingLastFrost(thirtyYears, clear, '2027-05-05').state).not.toBe('over');
  });

  it('says over after the latest year on record, and from July', () => {
    expect(rollingLastFrost(thirtyYears, daysFrom('2027-06-10', 9), '2027-06-10').state).toBe(
      'over',
    );
    // Without a forecast the record alone is not quite enough.
    expect(rollingLastFrost(thirtyYears, [], '2027-06-10').state).toBe('probably-over');
    expect(rollingLastFrost(null, [], '2027-07-15').state).toBe('over');
    const july = daysFrom('2027-07-01', 16);
    july[9] = aDay('2027-07-10', { tMinC: -1 });
    expect(rollingLastFrost(thirtyYears, july, '2027-07-01').state).toBe('possible');
    const cold = daysFrom('2027-10-20', 5, { tMinC: -3 });
    expect(rollingLastFrost(thirtyYears, cold, '2027-10-20').state).toBe('over');
  });

  it('does not say over while a frost stands further ahead in the forecast', () => {
    const days = daysFrom('2027-05-19', 16);
    expect(rollingLastFrost(thirtyYears, days, '2027-05-19').state).toBe('over');
    days[9] = aDay('2027-05-28', { tMinC: -1 });
    expect(rollingLastFrost(thirtyYears, days, '2027-05-19')).toMatchObject({
      state: 'possible',
      clearUntil: '2027-05-26',
    });
  });

  it('looks at the same nights before nine in the morning as after', () => {
    const days = daysFrom('2027-05-10', 16);
    days[7] = aDay('2027-05-17', { tMinC: -3 });
    const inAWeek = { state: 'expected', clearUntil: '2027-05-16', next: { date: '2027-05-17' } };
    for (const hour of [0, 5, 8, 9, 14]) {
      expect(rollingLastFrost(thirtyYears, days, '2027-05-10', { hour })).toMatchObject(inAWeek);
    }
    // The night in progress counts until it is over.
    days[0] = aDay('2027-05-10', { tMinC: -1 });
    const at = (hour: number) => rollingLastFrost(thirtyYears, days, '2027-05-10', { hour });
    expect(at(5)).toMatchObject({ next: { date: '2027-05-10' }, clearUntil: null });
    expect(at(9)).toMatchObject(inAWeek);
  });

  it("goes by the user's own date when there is one", () => {
    const frost = { microclimate: 'average' as const, override: { lastFrost: '04-01' } };
    const on = (today: string) =>
      rollingLastFrost(thirtyYears, daysFrom(today, 16), today, { frost });
    expect(on('2027-03-20')).toMatchObject({ state: 'likely', chancePct: null });
    expect(on('2027-04-02')).toMatchObject({ state: 'probably-over', chancePct: null });
  });

  it('works without history', () => {
    const early = rollingLastFrost(null, daysFrom('2027-03-10', 16), '2027-03-10');
    expect(early).toMatchObject({ state: 'likely', chancePct: null });
    const late = rollingLastFrost(null, daysFrom('2027-06-01', 16), '2027-06-01');
    expect(late.state).toBe('probably-over');
  });
});
