import { describe, expect, it } from 'vitest';
import { addDays } from '../dates';
import type { ISODate, RainReading } from '../types';
import { buildTimeline, spreadGaugeTotal } from '.';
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

describe('one reading after another', () => {
  /** As the app writes a reading down: a row for each day since the one before. */
  const read = (on: ISODate, hour: number, totalMm: number, from = on) =>
    spreadGaugeTotal({ totalMm, from, to: on, days: [] }).map(({ date, mm }) =>
      gauge(date, mm, at(on, hour)),
    );
  const wet = (rain: Partial<Record<ISODate, Record<number, number>>>) =>
    Object.entries(rain).reduce(
      (weather, [date, mm = {}]) => hourly(weather, date, mm, { fetchedAt: at(TOMORROW, 0) }),
      dry,
    );

  it('counts the rain in between once, at the hour that it fell', () => {
    const weather = wet({ [YESTERDAY]: { 14: 9 } });
    const first = read(YESTERDAY, 9, 0);
    const input = { weather, hour: 9 };
    // Until the gauge is read again, the service has the word.
    expect(dayOf(YESTERDAY, { ...input, rainReadings: first })?.fallenMm).toBe(9);

    const rainReadings = [...first, ...read(TODAY, 9, 9)];
    expect(dayOf(YESTERDAY, { ...input, rainReadings })).toMatchObject({
      rainMm: 9,
      fallenMm: 9,
      source: 'gauge',
    });
    expect(dayOf(YESTERDAY, { ...input, rainReadings })?.fallenByHourMm?.[14]).toBe(9);
    expect(dayOf(TODAY, { ...input, rainReadings })).toMatchObject({ rainMm: 0, fallenMm: 0 });
  });

  it('shares out what was in the gauge as the service saw it fall', () => {
    const weather = wet({ [YESTERDAY]: { 5: 4, 14: 6 }, [TODAY]: { 5: 3, 12: 1 } });
    const rainReadings = [...read(YESTERDAY, 9, 2), ...read(TODAY, 9, 12)];
    const input = { weather, rainReadings, hour: 18 };
    expect(dayOf(YESTERDAY, input)?.fallenMm).toBeCloseTo(2 + 8, 5);
    expect(dayOf(TODAY, input)?.fallenMm).toBeCloseTo(4 + 1, 5);
  });

  it('leaves out rain that the service saw and the gauge did not', () => {
    const weather = wet({ [YESTERDAY]: { 14: 9 } });
    const rainReadings = [...read(YESTERDAY, 9, 0), ...read(TODAY, 9, 0)];
    expect(dayOf(YESTERDAY, { weather, rainReadings, hour: 9 })?.fallenMm).toBe(0);
  });

  it('comes to what was in the gauge, however often it is read', () => {
    const start = addDays(TODAY, -24);
    const calm = steady({ from: start, to: TODAY, today: TODAY });
    for (const every of [1, 2, 3, 5, 8]) {
      let weather = calm;
      let rainReadings = read(start, 9, 0);
      let inGauge = 0;
      for (let n = 1; n <= 24; n++) {
        const date = addDays(start, n);
        const showers = { [(n * 7) % 24]: (n % 4) * 1.5, [(n * 5) % 24]: n % 3 };
        weather = hourly(weather, date, showers, { fetchedAt: at(TOMORROW, 0) });
        if (n % every !== 0) continue;
        const mm = (n * 11) % 13;
        rainReadings = [...rainReadings, ...read(date, 9, mm, addDays(date, 1 - every))];
        inGauge += mm;
      }
      const lastRead = addDays(start, Math.floor(24 / every) * every);
      const { days = [] } =
        buildTimeline({ weather, rainReadings, today: TODAY, hour: 23, timeZone: 'UTC' }) ?? {};
      const until = days.filter((d) => d.date <= lastRead);
      const sum = (mm: readonly number[]) => mm.reduce((a, b) => a + b, 0);
      const afterLast = sum(until.at(-1)?.fallenByHourMm?.slice(9) ?? []);
      expect(sum(until.map((d) => d.fallenMm)) - afterLast, `every ${every} days`).toBeCloseTo(
        inGauge,
        5,
      );
    }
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
