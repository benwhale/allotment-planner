import { describe, expect, it } from 'vitest';
import { hourOn } from '../clock';
import { addDays } from '../dates';
import type { ISODate } from '../types';
import { buildTimeline } from '.';
import { at, hourly, steady } from './fixtures/build';

const TODAY = '2026-07-15';
const YESTERDAY = addDays(TODAY, -1);
const TOMORROW = addDays(TODAY, 1);
const dry = steady({ from: addDays(TODAY, -5), to: addDays(TODAY, 3), today: TODAY });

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
