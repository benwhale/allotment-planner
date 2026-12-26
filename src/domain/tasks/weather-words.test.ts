import { describe, expect, it } from 'vitest';
import type { FrostSettings, WeatherDay } from '../types';
import { buildTimeline } from '../water';
import {
  momentWords,
  rainAheadWords,
  rainPastWords,
  skyWords,
  weekAhead,
  weekOfWater,
} from './weather-words';

const aDay = (date: string, over: Partial<WeatherDay> = {}): WeatherDay => ({
  key: `sample:${date}`,
  date,
  kind: 'forecast',
  rainMm: 0,
  et0Mm: 3,
  tMinC: 8,
  tMaxC: 17.6,
  sunHours: 4,
  fetchedAt: Date.UTC(2027, 5, 10, 12),
  ...over,
});

describe('skyWords', () => {
  const days = [
    aDay('2027-06-10'),
    aDay('2027-06-11', { tMinC: 2.7, tMaxC: 12, rainMm: 6, weatherCode: 61, sunHours: 0 }),
    aDay('2027-06-12', { tMinC: -0.3 }),
  ];
  it('speaks of today until the evening, and of tonight’s low', () => {
    expect(skyWords(days, { date: '2027-06-10', hour: 9 })).toEqual({
      conditions: 'bright',
      day: 'Sunny spells, up to 18 °C',
      night: 'Down to about 3 °C tonight.',
      gusts: '',
    });
  });
  it('speaks of tomorrow in the evening', () => {
    expect(skyWords(days, { date: '2027-06-10', hour: 18 })).toEqual({
      conditions: 'rain',
      day: 'Rain tomorrow, up to 12 °C',
      night: 'Down to about 3 °C tonight.',
      gusts: '',
    });
    expect(skyWords(days, { date: '2027-06-11', hour: 12 })?.night).toBe(
      'Down to about 0 °C tonight.',
    );
  });
  it('tells the gusts of the same day, in miles or kilometres an hour', () => {
    const windy = [aDay('2027-06-10', { gustKmh: 50 }), aDay('2027-06-11', { gustKmh: 30 })];
    const gusts = (hour: number, unit?: 'mph' | 'kmh') =>
      skyWords(windy, { date: '2027-06-10', hour }, undefined, unit)?.gusts;
    expect(gusts(9)).toBe('Gusts up to 31 mph.');
    expect(gusts(9, 'kmh')).toBe('Gusts up to 50 km/h.');
    expect(gusts(20, 'kmh')).toBe('Gusts up to 30 km/h.');
    expect(weekAhead(windy, '2027-06-10')[0]?.gusts).toBe('Gusts up to 19 mph');
  });
  it('gives the low of the night itself, as cold as the plot is', () => {
    // The day after tomorrow's evening is colder than its morning.
    const cold = [aDay('2027-06-10'), aDay('2027-06-11', { tMinC: -3, night: { minC: 7 } })];
    const tonight = (frost?: FrostSettings) =>
      skyWords(cold, { date: '2027-06-10', hour: 9 }, frost)?.night;
    expect(tonight()).toBe('Down to about 7 °C tonight.');
    expect(tonight({ microclimate: 'frost-pocket' })).toBe('Down to about 5 °C tonight.');
  });
  it('takes the small hours to be the same night', () => {
    const at = (hour: number) => skyWords(days, { date: '2027-06-11', hour })?.night;
    expect(at(3)).toBe('Down to about 3 °C tonight.');
    expect(at(6)).toBe('Down to about 0 °C tonight.');
  });
  it('says only what is known', () => {
    expect(skyWords(days, { date: '2027-06-12', hour: 9 })?.night).toBe('');
    expect(skyWords(days, { date: '2027-06-12', hour: 20 })).toBeNull();
    expect(skyWords([], { date: '2027-06-12', hour: 9 })).toBeNull();
  });
});

describe('rain in words', () => {
  const now = { date: '2027-06-10', hour: 9 };
  it('looks back', () => {
    expect(rainPastWords(0.3)).toBe('No rain in the last 7 days.');
    expect(rainPastWords(8.6)).toBe('9 mm of rain in the last 7 days.');
  });
  it('looks ahead, with how sure it is and when it starts', () => {
    const ahead = { hoursKnown: 48, mm: 4.2, probPct: 80 };
    const startsAt = { date: '2027-06-11', hour: 14 };
    expect(rainAheadWords({ ...ahead, startsAt }, now)).toBe(
      'About 4 mm is likely in the next two days, starting tomorrow afternoon (80%).',
    );
    expect(rainAheadWords({ ...ahead, probPct: 45 }, now)).toBe(
      'About 4 mm is possible in the next two days (45%).',
    );
    expect(rainAheadWords({ hoursKnown: 48, mm: 0.6 }, now)).toBe(
      'About 1 mm is expected in the next two days.',
    );
    expect(rainAheadWords({ hoursKnown: 48, mm: 0 }, now)).toBe(
      'None is expected in the next two days.',
    );
  });
  it('is silent when the forecast has run out', () => {
    expect(rainAheadWords({ hoursKnown: 12, mm: 0 }, now)).toBe('');
  });
});

describe('momentWords', () => {
  const now = { date: '2027-06-10', hour: 9 };
  it.each([
    ['2027-06-10', 9, 'now'],
    ['2027-06-10', 11, 'this morning'],
    ['2027-06-10', 15, 'this afternoon'],
    ['2027-06-10', 21, 'this evening'],
    ['2027-06-11', 2, 'tonight'],
    ['2027-06-11', 8, 'tomorrow morning'],
    ['2027-06-12', 3, 'tomorrow night'],
    ['2027-06-12', 7, 'on Sat 12 Jun in the morning'],
    ['2027-06-13', 1, 'on the night of Sat 12 Jun'],
  ])('%s at %i is %s', (date, hour, words) => {
    expect(momentWords({ date, hour }, now)).toBe(words);
  });
  it('has a word for the end of the night', () => {
    expect(momentWords({ date: '2027-06-10', hour: 4 }, { date: '2027-06-10', hour: 1 })).toBe(
      'before dawn',
    );
  });
});

describe('weekOfWater', () => {
  it('sets the rain that has fallen against what went, over seven days', () => {
    const weather = Array.from({ length: 12 }, (_, i) =>
      aDay(`2027-06-${String(i + 1).padStart(2, '0')}`, { kind: 'observed', rainMm: 2 }),
    );
    const timeline = buildTimeline({ weather, today: '2027-06-10', hour: 9 });
    expect(timeline && weekOfWater(timeline)).toEqual({ rainMm: 14, lostMm: 21 });
  });
});

describe('weekAhead', () => {
  it('has a line for each of the next seven days', () => {
    const days = Array.from({ length: 12 }, (_, i) =>
      aDay(`2027-06-${String(i + 8).padStart(2, '0')}`),
    );
    const week = weekAhead(days, '2027-06-10');
    expect(week.map(({ name }) => name)).toEqual([
      'Tomorrow',
      'Sat 12 Jun',
      'Sun 13 Jun',
      'Mon 14 Jun',
      'Tue 15 Jun',
      'Wed 16 Jun',
      'Thu 17 Jun',
    ]);
    expect(week[0]).toEqual({
      date: '2027-06-11',
      name: 'Tomorrow',
      conditions: 'bright',
      sky: 'Sunny spells, 8 to 18 °C',
      gusts: '',
      rainMm: 0,
      probPct: undefined,
    });
  });

  it('gives the rain in whole millimetres with its chance, and calls a sprinkle dry', () => {
    const wet = { rainMm: 1.2, rainProb: 63.7, weatherCode: 61, sunHours: 0 };
    const days = [aDay('2027-06-11', wet), aDay('2027-06-12', { rainMm: 0.3, rainProb: 40 })];
    expect(weekAhead(days, '2027-06-10').map(({ rainMm, probPct }) => [rainMm, probPct])).toEqual([
      [1, 64],
      [0, undefined],
    ]);
  });

  it('is as cold as the plot is, and never colder at noon than at night', () => {
    const days = [aDay('2027-06-11', { tMinC: 1 }), aDay('2027-06-12', { tMinC: 7, tMaxC: 7.2 })];
    const sky = (microclimate: FrostSettings['microclimate']) =>
      weekAhead(days, '2027-06-10', { microclimate }).map((day) => day.sky);
    expect(sky('frost-pocket')).toEqual(['Sunny spells, −1 to 18 °C', 'Sunny spells, 5 to 7 °C']);
    expect(sky('sheltered')).toEqual(['Sunny spells, 2 to 18 °C', 'Sunny spells, 7 to 7 °C']);
  });

  it('leaves out the days that nobody knows yet', () => {
    expect(weekAhead([aDay('2027-06-13')], '2027-06-10').map(({ name }) => name)).toEqual([
      'Sun 13 Jun',
    ]);
  });
});
