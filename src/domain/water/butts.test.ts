import { describe, expect, it } from 'vitest';
import { addDays } from '../dates';
import type { ISODate, Structure, WateringEvent, WeatherDay } from '../types';
import { type Butt, buildTimeline, buttLevels, levelSeen } from '.';
import { hourly, meta, pouring, steady } from './fixtures/build';

const TODAY = '2026-06-15';
const day = (n: number): ISODate => addDays(TODAY, n);

const structure = (over: Partial<Structure>): Structure => ({
  ...meta(),
  plotId: 'plot',
  name: 'Thing',
  kind: 'shed',
  z: 0,
  shape: { type: 'rect', x: 0, y: 0, w: 250, h: 160 }, // 4 square metres
  ...over,
});
const shed = structure({ id: 'shed' });
const butt = (over: Partial<Butt['butt']> = {}, id = 'butt') =>
  structure({
    id,
    kind: 'waterbutt',
    shape: { type: 'circle', cx: 300, cy: 80, r: 30 },
    butt: {
      capacityL: 200,
      levelL: 100,
      levelAt: day(-10),
      roofStructureId: 'shed',
      ...over,
    },
  }) as Butt;

const from = (litres: number, date: ISODate, sourceButtId = 'butt') =>
  pouring(date, litres, { sourceButtId });

/** Dry weather from ten days ago to a fortnight ahead, but for the rain given by day. */
const weatherWith = (rain: Record<number, number> = {}, prob: Record<number, number> = {}) =>
  steady({
    from: day(-10),
    to: day(14),
    today: TODAY,
    rain: byDate(rain),
    prob: byDate(prob),
  });
const byDate = (values: Record<number, number>) =>
  Object.fromEntries(Object.entries(values).map(([n, value]) => [day(Number(n)), value]));

function levels(
  structures: Structure[],
  weather: WeatherDay[] = weatherWith(),
  waterings: WateringEvent[] = [],
  hour = 12,
) {
  const timeline = buildTimeline({ weather, today: TODAY, hour, timeZone: 'UTC' });
  if (!timeline) throw new Error('no weather');
  return buttLevels({ structures, waterings, timeline });
}
const levelOf = (...args: Parameters<typeof levels>) => {
  const level = levels(...args).get('butt');
  if (!level) throw new Error('no level');
  return level;
};

describe('buttLevels', () => {
  it('rises with the rain on its roof', () => {
    // 4 square metres, 9.5 mm once the roof is wet, and a fifth is lost on the way.
    const { levelL, roofM2 } = levelOf([shed, butt()], weatherWith({ '-3': 10 }));
    expect(roofM2).toBe(4);
    expect(levelL).toBeCloseTo(100 + 4 * 9.5 * 0.8, 5);
    // Drizzle only wets the roof.
    expect(levelOf([shed, butt()], weatherWith({ '-3': 0.5 })).levelL).toBe(100);
  });

  it('falls with what is drawn from it, and with nothing else', () => {
    const waterings = [
      from(30, day(-2)),
      from(20, TODAY),
      from(40, day(-1), 'another butt'),
      pouring(day(-1), 40),
    ];
    expect(levelOf([shed, butt()], undefined, waterings).levelL).toBe(50);
  });

  it('never holds more than it can, or less than nothing', () => {
    const wet = levelOf([shed, butt()], weatherWith({ '-5': 60, '-4': 60 }));
    expect(wet.levelL).toBe(200);
    const drained = levelOf([shed, butt()], undefined, [from(500, day(-2))]);
    expect(drained.levelL).toBe(0);
    // What was poured beyond that must have come from somewhere else, so it leaves no debt.
    const refilled = levelOf([shed, butt()], weatherWith({ '-1': 10 }), [from(500, day(-2))]);
    expect(refilled.levelL).toBeCloseTo(30.4, 5);
  });

  it('takes the level that the user saw to hold the rain of that day', () => {
    const seen = butt({ levelL: 80, levelAt: day(-3) });
    const { levelL, series } = levelOf([shed, seen], weatherWith({ '-5': 10, '-3': 10 }));
    expect(levelL).toBe(80);
    expect(series[0]).toMatchObject({ date: day(-3), levelL: 80 });
  });

  it('counts what was drawn before there was weather to go by', () => {
    const old = butt({ levelL: 150, levelAt: day(-40) });
    expect(levelOf([shed, old], undefined, [from(60, day(-30))]).levelL).toBe(90);
  });

  it('counts the rain that has fallen today, and the rest from tomorrow', () => {
    const { levelL, series } = levelOf(
      [shed, butt()],
      hourly(weatherWith(), TODAY, { 9: 5, 15: 5 }),
    );
    expect(levelL).toBeCloseTo(100 + 4 * 4.5 * 0.8, 5);
    const tomorrow = series.find((d) => d.date === day(1));
    // The roof is wetted once a day, not twice.
    expect(tomorrow?.levelL).toBeCloseTo(100 + 4 * 9.5 * 0.8, 5);
  });

  it('shares the rain between the butts on one roof, and a full one passes its share on', () => {
    const both = [
      shed,
      butt({ levelL: 195 }),
      butt({ levelL: 0 }, 'second'),
      butt({ roofStructureId: undefined, levelL: 0 }, 'by hand'),
    ];
    const found = levels(both, weatherWith({ '-3': 10 }));
    expect(found.get('butt')?.levelL).toBe(200);
    expect(found.get('second')?.levelL).toBeCloseTo(4 * 9.5 * 0.8 - 5, 5);
    expect(found.get('by hand')).toMatchObject({ levelL: 0, roofM2: 0, nextRain: null });
  });

  it('lets a butt have a part of a roof to itself', () => {
    const half = { roofAreaM2: 2, levelL: 0 };
    const found = levels([shed, butt(half), butt(half, 'other')], weatherWith({ '-3': 10 }));
    expect([...found.values()].map((l) => l.levelL)).toEqual([2 * 9.5 * 0.8, 2 * 9.5 * 0.8]);
  });

  it('is filled by hand once its shed has gone', () => {
    const level = levelOf([butt()], weatherWith({ '-3': 10 }));
    expect(level).toMatchObject({ roofM2: 0, levelL: 100 });
  });

  it('says when it will run out at the rate it was used', () => {
    const used = Array.from({ length: 14 }, (_, i) => from(10, day(-i)));
    const seen = butt({ levelL: 55, levelAt: TODAY });
    const dry = levelOf([shed, seen], undefined, used);
    // 45 litres are left after today's can, and there is no drawing the last ten.
    expect(dry).toMatchObject({ levelL: 45, useLPerDay: 10, daysUntilEmpty: 4 });
    const likely = levelOf([shed, seen], weatherWith({ 2: 10 }, { 2: 80 }), used);
    expect(likely.daysUntilEmpty).toBe(7);
    const unlikely = levelOf([shed, seen], weatherWith({ 2: 10 }, { 2: 40 }), used);
    expect(unlikely.daysUntilEmpty).toBe(4);
    expect(levelOf([shed, seen]).daysUntilEmpty).toBeNull();
  });

  it('says what the next good rain should bring', () => {
    const weather = weatherWith({ 1: 1, 2: 9, 4: 12 }, { 1: 90, 2: 40, 4: 80 });
    const half = levelOf([shed, butt()], weather);
    expect(half.nextRain).toMatchObject({ date: day(4), mm: 12, probPct: 80 });
    expect(half.nextRain?.addsL).toBeCloseTo(4 * 11.5 * 0.8, 5);
    expect(levelOf([shed, butt({ levelL: 190 })], weather).nextRain?.addsL).toBeLessThan(10);
    expect(levelOf([shed, butt()]).nextRain).toBeNull();
  });

  it('accounts for every litre', () => {
    const rain = { '-9': 14, '-7': 3, '-6': 8, '-2': 25, 1: 6, 5: 11 };
    const waterings = [from(60, day(-8)), from(90, day(-5)), from(75, day(-1)), from(20, TODAY)];
    const { series } = levelOf([shed, butt()], weatherWith(rain), waterings);
    expect(series.map((d) => d.date)).toEqual(series.map((_, i) => day(i - 10)));
    let before = 100;
    for (const { levelL, caughtL, drawnL } of series) {
      expect(levelL).toBeCloseTo(before + caughtL - drawnL, 5);
      expect(levelL).toBeGreaterThanOrEqual(0);
      expect(levelL).toBeLessThanOrEqual(200);
      before = levelL;
    }
  });
});

describe('levelSeen', () => {
  it('sets the estimate to what the user sees, whatever was drawn that day', () => {
    const before = [from(30, TODAY)];
    const seen = butt(levelSeen(butt(), 120, TODAY, before));
    expect(levelOf([shed, seen], undefined, before).levelL).toBe(120);
    expect(levelOf([shed, seen], undefined, [...before, from(10, TODAY)]).levelL).toBe(110);
    // Even when that watering turns out to be a mistake.
    const full = butt(levelSeen(butt(), 500, TODAY, before));
    expect(levelOf([shed, full], undefined, before).levelL).toBe(200);
    expect(levelOf([shed, full]).levelL).toBe(200);
  });
});
