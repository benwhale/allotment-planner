import { describe, expect, it } from 'vitest';
import { addDays } from '../dates';
import type { WeatherDay } from '../types';
import { tasksForPlanting } from '.';
import type { TaskContext } from './tasks';
import { aDay, aPlanting, frost, parsnip, tomato } from './test-crops';

/** From five days ago to ten days ahead. Rain and soil are listed from today on. */
const forecast = (
  today: string,
  {
    rain = [],
    soil = [],
    usual = {},
  }: { rain?: number[]; soil?: number[]; usual?: Partial<WeatherDay> },
): WeatherDay[] =>
  Array.from({ length: 16 }, (_, i) => {
    const n = i - 5;
    return aDay(addDays(today, n), {
      soilTemp6cmC: soil[Math.max(0, Math.min(n, soil.length - 1))] ?? 12,
      kind: n < 0 ? 'observed' : 'forecast',
      ...usual,
      rainMm: rain[n] ?? 0,
    });
  });

const textsOf = (task: ReturnType<typeof tasksForPlanting>[number] | undefined) =>
  (task?.reasons ?? []).flatMap((r) => (r.kind === 'text' ? [r.text] : []));

describe('the best day to sow', () => {
  const today = '2027-04-13'; // a Tuesday
  const said = (weather: WeatherDay[], over: Partial<TaskContext> = {}) =>
    textsOf(
      tasksForPlanting(aPlanting(parsnip), { crop: parsnip, frost, today, weather, ...over })[0],
    ).filter((text) => /best:/.test(text));

  it('is the dry one before rain', () => {
    expect(said(forecast(today, { rain: [0, 0, 0, 0, 4] }))).toEqual([
      'Thu 15 Apr or Fri 16 Apr looks best: dry, with rain to follow',
    ]);
    expect(said(forecast(today, { rain: [0, 4] }))).toEqual([
      'Today looks best: dry, with rain to follow',
    ]);
  });

  it('is not named when the days are alike', () => {
    expect(said(forecast(today, {}))).toEqual([]);
  });

  it('is not on wet ground, or just before a downpour', () => {
    expect(said(forecast(today, { rain: [12, 0, 0, 0, 0, 0, 0] }))).toEqual([
      'Thu 15 Apr, Fri 16 Apr or Sat 17 Apr looks best: clear of the heaviest rain',
    ]);
    expect(said(forecast(today, { rain: [0, 0, 0, 0, 0, 30] }))).toEqual([
      'Today, tomorrow or Thu 15 Apr looks best: clear of the heaviest rain',
    ]);
  });

  it('is never just before a downpour, or on ground that is soaked', () => {
    expect(said(forecast(today, { rain: [6, 0, 0, 0, 30] }))).toEqual([
      'Tomorrow looks best: clear of the heaviest rain',
    ]);
    expect(said(forecast(today, { rain: [0, 14, 14] })).join()).not.toMatch(/^Today/);
    const saidAfter = (past: Partial<WeatherDay>[]) => {
      const weather = forecast(today, { rain: [0, 4] });
      past.forEach((day, i) => {
        weather[4 - i] = aDay(addDays(today, -1 - i), {
          ...{ kind: 'observed', soilTemp6cmC: 12 },
          ...day,
        });
      });
      return said(weather).join();
    };
    // It fell, however unlikely it had been.
    expect(saidAfter([{ rainMm: 12, rainProb: 30 }])).not.toMatch(/^Today/);
    expect(saidAfter([{ rainMm: 9 }, { rainMm: 9 }, { rainMm: 9 }])).not.toMatch(/^Today/);
    expect(saidAfter([])).toBe('Today looks best: dry, with rain to follow');
  });

  it('does not count on rain that is unlikely', () => {
    const usual = { rainProb: 30 };
    expect(said(forecast(today, { rain: [0, 0, 0, 4], usual }))).toEqual([]);
  });

  it('is not today any more in the evening', () => {
    expect(said(forecast(today, { rain: [0, 4] }), { hour: 19 })).toEqual([]);
  });

  it('is nobody’s business under glass, without a forecast, or on wet soil in winter', () => {
    const weather = forecast(today, { rain: [0, 4] });
    expect(said(weather, { bed: { cover: 'polytunnel' } })).toEqual([]);
    expect(said(weather.slice(0, 6))).toEqual([]);
    const march = '2027-03-20';
    expect(said(forecast(march, { rain: [0, 4] }), { today: march })).toEqual([]);
  });

  it('is within the time for the crop', () => {
    const late = tasksForPlanting(aPlanting(parsnip), { crop: parsnip, frost, today })[0]?.window
      .to;
    const day = late ?? '';
    expect(said(forecast(day, { rain: [12] }), { today: day })).toEqual([]);
  });
});

describe('from when a job that waits can be done', () => {
  const today = '2027-03-16'; // a Tuesday
  const waiting = (soil: number[], days = 16) => {
    const weather = forecast(today, { soil }).slice(0, days);
    return tasksForPlanting(aPlanting(parsnip), { crop: parsnip, frost, today, weather })[0];
  };

  it('is the first day on which the soil has been warm enough', () => {
    const task = waiting([5, 9, 9, 9, 9, 9, 9, 9, 9, 9]);
    expect(task?.kind).toBe('wait');
    expect(textsOf(task)).toEqual(['It should be warm enough from about Fri 19 Mar']);
  });

  it('is further off than the forecast can be trusted', () => {
    expect(textsOf(waiting([4]))).toEqual(['The next few days look no better']);
  });

  it('is not guessed at where the forecast ends', () => {
    expect(textsOf(waiting([4], 8))).toEqual([]);
  });

  it('is the day after the last cold morning that would harm what is planted out', () => {
    const day = '2027-05-24'; // a Monday
    const planting = aPlanting(tomato, {
      actual: { sowIndoors: '2027-03-25', prickOut: '2027-04-12', hardenOff: '2027-05-09' },
    });
    const wordsWith = (coldIn: number) => {
      const weather = forecast(day, { soil: [13] });
      weather[5 + coldIn] = aDay(addDays(day, coldIn), { soilTemp6cmC: 13, tMinC: 1 });
      const tasks = tasksForPlanting(planting, { crop: tomato, frost, today: day, weather });
      return textsOf(tasks.find(({ kind }) => kind === 'wait'));
    };
    expect(wordsWith(3)).toEqual(['It should be warm enough from about Fri 28 May']);
    expect(wordsWith(6)).toEqual(['The next few days look no better']);
  });
});
