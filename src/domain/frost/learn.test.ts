import { describe, expect, it } from 'vitest';
import { addDays } from '../dates';
import { aDay } from '../schedule/test-crops';
import type { ColdReading, WeatherDay } from '../types';
import {
  areaLow,
  compareReadings,
  kindLike,
  lastSetBack,
  learnCold,
  learnedWords,
  type PlotFrost,
} from './learn';
import { frostOutlook, nightLow } from './outlook';

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
let made = 0;
const read = (date: string, minC: number, over: Partial<ColdReading> = {}): ColdReading => ({
  ...{ ...meta, id: `r${++made}`, plotId: 'plot', date, since: addDays(date, -7), minC },
  ...over,
});
/** Nights that are over, each with its low. */
const nights = (lows: Record<string, number>): WeatherDay[] =>
  Object.entries(lows).map(([date, minC]) => aDay(date, { tMinC: minC - 5, night: { minC } }));
/** A reading for each difference, a week apart, of an area that had zero every time. */
const off = (...differences: number[]) =>
  differences.map((c, n) => read(addDays('2027-01-07', n * 7), c, { areaMinC: 0 }));
const learn = (readings: ColdReading[]) => learnCold(compareReadings(readings, []));

describe('the low of the area for a reading', () => {
  const span = { since: '2027-01-01', date: '2027-01-04' };

  it('is that of the coldest night after the thermometer was set back', () => {
    const lows = { '2027-01-01': -9, '2027-01-02': 3, '2027-01-03': -2, '2027-01-04': 1 };
    expect(areaLow(nights({ ...lows, '2027-01-05': -9 }), span)).toBe(-2);
  });

  it('is not known when a night is missing', () => {
    expect(areaLow(nights({ '2027-01-02': 3, '2027-01-04': 1 }), span)).toBeNull();
    expect(areaLow([], span)).toBeNull();
  });

  it('waits for the weather of a night that was only forecast', () => {
    const night = { since: '2027-01-03', date: '2027-01-04' };
    const at = (time: string) => [
      aDay('2027-01-04', {
        ...{ kind: 'forecast', tMinC: -2 },
        fetchedAt: Date.parse(`2027-01-${time}Z`),
      }),
    ];
    expect(areaLow(at('03T20:00'), night)).toBeNull();
    expect(areaLow(at('04T10:00'), night)).toBe(-2);
  });
});

describe('what the readings teach', () => {
  it('is nothing before the fourth', () => {
    expect(learn(off(-2, -2, -2))).toBeNull();
    expect(learn(off(-2, -2, -2, -2))).toEqual({
      ...{ tempC: -2, readings: 4, coldestC: -2, warmestC: -2 },
    });
  });

  it('is the middle one, so that a slip does no harm', () => {
    expect(learn(off(-2, -1.5, -2.5, 15, -2))?.tempC).toBe(-2);
    expect(learn(off(-1, -3, -2, 0))).toMatchObject({ tempC: -1.5, coldestC: -3, warmestC: 0 });
  });

  it('leaves out mild nights and those without weather', () => {
    const mild = read('2027-07-01', 9, { areaMinC: 14 });
    const unknown = read('2027-02-10', -9);
    expect(compareReadings([mild, unknown], []).map(({ use }) => use)).toEqual([
      'too-mild',
      'unknown',
    ]);
    expect(learn([...off(-2, -2, -2), mild, unknown])).toBeNull();
  });

  it('goes by the latest twenty', () => {
    const old = Array.from({ length: 30 }, () => -5);
    const late = Array.from({ length: 20 }, () => -1);
    expect(learn(off(...old, ...late))).toMatchObject({ tempC: -1, readings: 20 });
  });

  it('goes less far for a warm plot than for a cold one', () => {
    expect(learn(off(5, 5, 5, 5))).toMatchObject({ tempC: 2, isLimited: true });
    expect(learn(off(-9, -9, -9, -9))).toMatchObject({ tempC: -6, isLimited: true });
    expect(learn(off(2, 2, 2, 2))).not.toHaveProperty('isLimited');
  });

  it('uses what was kept with a reading before the weather that is known now', () => {
    const reading = read('2027-01-02', -3, { since: '2027-01-01', areaMinC: -1 });
    expect(compareReadings([reading], nights({ '2027-01-02': 4 }))).toMatchObject([
      { areaMinC: -1, differenceC: -2, use: 'counts' },
    ]);
  });
});

describe('a plot that has been learned', () => {
  const today = '2027-05-12';
  const mild = [aDay('2027-05-13', { kind: 'forecast', tMinC: 1.5 })];
  const plot = (tempC: number, over: Partial<PlotFrost> = {}): PlotFrost => ({
    microclimate: 'average',
    learned: { tempC, readings: 5, coldestC: tempC - 1, warmestC: tempC + 1 },
    ...over,
  });

  it('has its own low, in place of the usual one for its kind', () => {
    const [night] = mild;
    if (!night) throw new Error('no night');
    expect(nightLow(night, plot(-3))).toBe(-1.5);
    expect(nightLow(night, plot(-3, { microclimate: 'frost-pocket' }))).toBe(-1.5);
    expect(nightLow(night, { microclimate: 'frost-pocket' })).toBe(-0.5);
  });

  it('is warned of a frost that the area does not get, and told why', () => {
    expect(frostOutlook(mild, today)).toMatchObject([{ level: 'ground-frost' }]);
    const [frost] = frostOutlook(mild, today, { frost: plot(-3) });
    expect(frost).toMatchObject({ level: 'air-frost', tMinC: -1.5, learned: { tempC: -3 } });
    expect(frost?.reasons.at(-1)).toEqual({
      kind: 'text',
      text: 'Your plot gets about 3\u00a0°C colder than the forecast',
    });
  });

  it('says nothing of a difference that is too small to matter', () => {
    const [frost] = frostOutlook(mild, today, { frost: plot(-0.4) });
    expect(frost?.learned).toBeUndefined();
    expect(frost?.reasons).toHaveLength(1);
    expect(learnedWords({ tempC: 0.4 })).toBe('Your plot gets about as cold as the forecast');
  });

  it('is like one of the kinds in Settings', () => {
    expect([-4, -1.5, -0.6, 0, 0.8].map((tempC) => kindLike({ tempC }))).toEqual([
      ...['frost-pocket', 'frost-pocket', 'average', 'average', 'sheltered'],
    ]);
  });
});

it('takes a thermometer to have been set back at the reading before', () => {
  const readings = [read('2027-01-08', 0), read('2027-01-22', 0), read('2027-01-15', 0)];
  expect(lastSetBack(readings, '2027-01-29')).toBe('2027-01-22');
  expect(lastSetBack(readings, '2027-01-15')).toBe('2027-01-08');
  expect(lastSetBack([], '2027-01-15')).toBe('2027-01-14');
});
