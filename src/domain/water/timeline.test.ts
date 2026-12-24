import { describe, expect, it } from 'vitest';
import { addDays } from '../dates';
import type { ISODate, RainReading } from '../types';
import { buildTimeline, spreadGaugeTotal } from '.';
import { hourOn } from './clock';
import { at, hourly, meta, steady } from './fixtures/build';

const TODAY = '2026-07-15';
const YESTERDAY = addDays(TODAY, -1);
const TOMORROW = addDays(TODAY, 1);
const dry = steady({ from: addDays(TODAY, -5), to: addDays(TODAY, 3), today: TODAY });

const gauge = (date: ISODate, mm: number, readAt: number): RainReading => ({
  ...meta(),
  plotId: 'plot',
  date,
  mm,
  createdAt: readAt,
  updatedAt: readAt + 8 * 3_600_000, // brought back by an undo that evening, which changes nothing
});

function dayOf(date: ISODate, input: Partial<Parameters<typeof buildTimeline>[0]>) {
  const timeline = buildTimeline({ weather: dry, today: TODAY, timeZone: 'UTC', ...input });
  return timeline?.days.find((d) => d.date === date);
}

describe('rain on the day itself', () => {
  // 5 mm early in the morning and 8 mm due in the evening.
  const wet = (probPct: number, fetchedAt?: number) =>
    hourly(dry, TODAY, { 6: 5, 20: 8 }, { probPct, ...(fetchedAt ? { fetchedAt } : {}) });

  it('has either fallen or is still to come', () => {
    const weather = wet(90, at(TODAY, 12));
    expect(dayOf(TODAY, { weather, hour: 12 })).toMatchObject({
      fallenMm: 5,
      rainMm: 13,
      forecast: { rainMm: 8, probPct: 90 },
    });
    expect(dayOf(TODAY, { weather, hour: 22 })).toMatchObject({
      fallenMm: 13,
      rainMm: 13,
      forecast: { rainMm: 0 },
    });
  });

  it('is only counted on when it is likely', () => {
    const weather = wet(35, at(TODAY, 12));
    expect(dayOf(TODAY, { weather, hour: 12 })).toMatchObject({ fallenMm: 5, rainMm: 5 });
    // The hours since the last update came and went, but nobody has said that it rained.
    expect(dayOf(TODAY, { weather, hour: 22 })).toMatchObject({ fallenMm: 5, rainMm: 5 });
    expect(dayOf(TODAY, { weather: wet(35, at(TODAY, 22)), hour: 22 })?.fallenMm).toBe(13);
  });

  it('is a guess all day when the forecast is from the day before', () => {
    const offline = (probPct: number) =>
      dayOf(TODAY, { weather: wet(probPct, at(YESTERDAY, 20)), hour: 12 });
    expect(offline(90)).toMatchObject({ fallenMm: 5, source: 'forecast' });
    expect(offline(35)).toMatchObject({ fallenMm: 0, rainMm: 0, source: 'forecast' });
  });

  it('is all still to come when there are no hours to go by', () => {
    const weather = dry.map((d) =>
      d.date === TODAY ? { ...d, kind: 'forecast' as const, rainMm: 13, rainProb: 80 } : d,
    );
    expect(dayOf(TODAY, { weather, hour: 12 })).toMatchObject({
      fallenMm: 0,
      rainMm: 13,
      forecast: { rainMm: 13, probPct: 80 },
    });
  });
});

describe('days that were only ever forecast', () => {
  it('count as far as their rain was likely', () => {
    const weather = (rainProb: number) =>
      dry.map((d) =>
        d.date === YESTERDAY ? { ...d, kind: 'forecast' as const, rainMm: 9, rainProb } : d,
      );
    expect(dayOf(YESTERDAY, { weather: weather(80) })).toMatchObject({ rainMm: 9, fallenMm: 9 });
    expect(dayOf(YESTERDAY, { weather: weather(60) })).toMatchObject({ rainMm: 0, fallenMm: 0 });
  });

  it('leave out rain ahead that is not likely, but still mention it', () => {
    const weather = dry.map((d) => (d.date === TOMORROW ? { ...d, rainMm: 9, rainProb: 60 } : d));
    expect(dayOf(TOMORROW, { weather })).toMatchObject({
      rainMm: 0,
      forecast: { rainMm: 9, probPct: 60 },
    });
  });
});

describe('the rain gauge', () => {
  it('beats the weather service', () => {
    const weather = dry.map((d) => (d.date === YESTERDAY ? { ...d, rainMm: 25 } : d));
    const rainReadings = [gauge(YESTERDAY, 4, at(TODAY, 9))];
    expect(dayOf(YESTERDAY, { weather, rainReadings })).toMatchObject({
      rainMm: 4,
      fallenMm: 4,
      source: 'gauge',
    });
  });

  it('knows nothing of the rain after it was read', () => {
    const weather = hourly(dry, TODAY, { 6: 5, 14: 10, 20: 8 }, { fetchedAt: at(TODAY, 18) });
    const rainReadings = [gauge(TODAY, 7, at(TODAY, 9))];
    expect(dayOf(TODAY, { weather, rainReadings, hour: 18 })).toMatchObject({
      fallenMm: 7 + 10,
      rainMm: 7 + 10 + 8,
      source: 'gauge',
    });
    // Read the next day, it holds all of the day's rain.
    const later = [gauge(TODAY, 20, at(TOMORROW, 9))];
    expect(dayOf(TODAY, { weather, rainReadings: later, today: TOMORROW })?.fallenMm).toBe(20);
  });

  it('takes the latest of two readings', () => {
    const readings = [gauge(YESTERDAY, 9, at(TODAY, 10)), gauge(YESTERDAY, 4, at(TODAY, 9))];
    expect(dayOf(YESTERDAY, { rainReadings: readings })?.fallenMm).toBe(9);
  });
});

describe('spreadGaugeTotal', () => {
  const weather = steady({
    from: '2026-06-01',
    to: '2026-06-05',
    rain: { '2026-06-02': 6, '2026-06-04': 2 },
  });
  const days = buildTimeline({ weather, today: '2026-06-05' })?.days ?? [];
  const mm = (totalMm: number, from: ISODate, to: ISODate) =>
    spreadGaugeTotal({ totalMm, from, to, days }).map((d) => d.mm);

  it('shares a total out as the rain fell', () => {
    expect(mm(12, '2026-06-01', '2026-06-05')).toEqual([0, 9, 0, 3, 0]);
  });

  it('gives shares that add up to the total', () => {
    const even = steady({
      from: '2026-06-01',
      to: '2026-06-03',
      rain: { '2026-06-01': 4, '2026-06-02': 4, '2026-06-03': 4 },
    });
    const { days: wet = [] } = buildTimeline({ weather: even, today: '2026-06-04' }) ?? {};
    const shares = spreadGaugeTotal({
      totalMm: 5,
      from: '2026-06-01',
      to: '2026-06-03',
      days: wet,
    });
    expect(shares.map((d) => d.mm)).toEqual([1.7, 1.6, 1.7]);
  });

  it('puts rain that no model saw on the last day', () => {
    expect(mm(5, '2026-06-05', '2026-06-07')).toEqual([0, 0, 5]);
  });

  it('does not count on rain that is still to come today', () => {
    const wet = hourly(weather, '2026-06-05', { 3: 2, 20: 30 }, { fetchedAt: at('2026-06-05', 9) });
    const timeline = buildTimeline({ weather: wet, today: '2026-06-05', hour: 9, timeZone: 'UTC' });
    const spread = spreadGaugeTotal({
      totalMm: 8,
      from: '2026-06-04',
      to: '2026-06-05',
      days: timeline?.days ?? [],
    });
    expect(spread.map((d) => d.mm)).toEqual([4, 4]);
  });
});

describe('hourOn', () => {
  it('reads the clock on the plot, in summer time as well', () => {
    const noonUtc = Date.parse('2026-07-15T12:00:00Z');
    expect(hourOn('2026-07-15', noonUtc, 'UTC')).toBe(12);
    expect(hourOn('2026-07-15', noonUtc, 'Europe/London')).toBe(13);
    expect(hourOn('2026-01-15', Date.parse('2026-01-15T12:00:00Z'), 'Europe/London')).toBe(12);
  });

  it('knows midnight, and has no answer for another day', () => {
    const lateUtc = Date.parse('2026-07-15T23:30:00Z');
    expect(hourOn('2026-07-15', lateUtc, 'Europe/London')).toBeNull();
    expect(hourOn('2026-07-16', lateUtc, 'Europe/London')).toBe(0);
    expect(hourOn('2026-07-15', 0, 'UTC')).toBeNull();
  });
});
