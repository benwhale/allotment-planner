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

/** The same butt, but one that came to the plot on a day that the test knows. */
const addedOn = (date: ISODate, one: Butt): Butt => ({
  ...one,
  createdAt: Date.parse(`${date}T09:00:00Z`),
});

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

  /** What is in two butts by the shed. Its whole roof sheds 30.4 litres in 10 mm of rain. */
  const pair = (one: Butt, other: Butt, weather = weatherWith({ '-3': 10 })) => {
    const found = levels([shed, one, other], weather);
    const litresIn = (id: string) => Number(found.get(id)?.levelL.toFixed(1));
    return [litresIn('butt'), litresIn('other')];
  };

  it('does not change a butt when the user looks at the one beside it', () => {
    const one = butt({ levelL: 0 });
    const other = butt({ levelL: 0 }, 'other');
    expect(pair(one, other)).toEqual([15.2, 15.2]);
    const seen = butt(levelSeen(other, 15.2, TODAY, []), 'other');
    expect(pair(one, seen)).toEqual([15.2, 15.2]);
    // Nor when a third one is full, which passes its share on to both.
    const full = butt({ levelL: 200 }, 'full');
    for (const beside of [other, seen]) {
      const found = levels([shed, one, beside, full], weatherWith({ '-3': 10 }));
      expect(found.get('butt')?.levelL).toBeCloseTo(15.2, 1);
    }
    // Last seen on different days, they share what has fallen since the later one.
    const between = butt({ levelL: 50, levelAt: day(-4) }, 'other');
    expect(pair(one, between, weatherWith({ '-6': 10, '-3': 10 }))).toEqual([30.4, 65.2]);
  });

  it('leaves a butt what it caught alone before the next one came', () => {
    const one = butt({ levelL: 0 });
    const added = addedOn(day(-3), butt({ levelL: 0, levelAt: day(-3) }, 'other'));
    const rain = weatherWith({ '-5': 10, '-3': 10, '-1': 10 });
    expect(pair(one, added, rain)).toEqual([76, 15.2]);
    // Looking at it does not change when it came.
    const seen = { ...added, butt: { ...added.butt, levelL: 15.2, levelAt: TODAY } };
    expect(pair(one, seen, rain)).toEqual([76, 15.2]);
    // The same goes for one with half of the roof to itself.
    const half = { ...added, butt: { ...added.butt, roofAreaM2: 2 } };
    expect(pair(one, half, rain)).toEqual([76, 15.2]);
  });

  it('lets a butt have a part of a roof to itself, and the others share the rest', () => {
    const half = { roofAreaM2: 2, levelL: 0 };
    expect(pair(butt(half), butt(half, 'other'))).toEqual([15.2, 15.2]);
    expect(pair(butt(half), butt({ levelL: 0 }, 'other'))).toEqual([15.2, 15.2]);
    const whole = { roofAreaM2: 5, levelL: 0 };
    expect(pair(butt(whole), butt({ levelL: 0 }, 'other'))).toEqual([38, 0]);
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
    // An empty one is empty, whether or not anybody used it.
    expect(levelOf([shed, butt({ levelL: 5 })]).daysUntilEmpty).toBe(0);
  });

  it('says what the next good rain should bring', () => {
    const weather = weatherWith({ 1: 1, 2: 9, 4: 12 }, { 1: 90, 2: 40, 4: 80 });
    const half = levelOf([shed, butt()], weather);
    expect(half.nextRain).toMatchObject({ date: day(4), mm: 12, probPct: 80 });
    expect(half.nextRain?.addsL).toBeCloseTo(4 * 11.5 * 0.8, 5);
    // No more than there is room for, after the drizzle of tomorrow.
    expect(levelOf([shed, butt({ levelL: 190 })], weather).nextRain?.addsL).toBeCloseTo(8.4, 5);
    expect(levelOf([shed, butt()]).nextRain).toBeNull();
  });

  it('has the next rain bring what the level then rises by', () => {
    const gain = ({ nextRain, series }: ReturnType<typeof levelOf>) => {
      const at = series.findIndex((d) => d.date === nextRain?.date);
      const isToday = series[at]?.when === 'today';
      const [before, after] = isToday ? [at, at + 1] : [at - 1, at];
      return (series[after]?.levelL ?? 0) - (series[before]?.levelL ?? 0);
    };
    // Half of the roof, or all of it beside a butt that is full.
    const rain = weatherWith({ 2: 10 }, { 2: 90 });
    const shared = levelOf([shed, butt(), butt({}, 'other')], rain);
    expect(shared.nextRain?.addsL).toBeCloseTo(15.2, 5);
    expect(gain(shared)).toBeCloseTo(15.2, 5);
    const besideFull = levelOf([shed, butt(), butt({ levelL: 200 }, 'other')], rain);
    expect(besideFull.nextRain?.addsL).toBeCloseTo(30.4, 5);
    expect(gain(besideFull)).toBeCloseTo(30.4, 5);

    // The roof is wet already when the rest of today's rain comes.
    const showers = hourly(weatherWith({}, { 0: 90 }), TODAY, { 9: 5, 15: 5 });
    const today = levelOf([shed, butt()], showers);
    expect(today.nextRain).toMatchObject({ date: TODAY, mm: 5 });
    expect(today.nextRain?.addsL).toBeCloseTo(5 * 4 * 0.8, 5);
    expect(gain(today)).toBeCloseTo(5 * 4 * 0.8, 5);
  });

  it('counts no rain of the day on which the level was seen, nor promises any', () => {
    const seen = butt({ levelL: 50, levelAt: TODAY });
    const showers = hourly(weatherWith({ 3: 10 }, { 0: 90, 3: 90 }), TODAY, { 9: 5, 15: 5 });
    const { nextRain, series } = levelOf([shed, seen], showers);
    expect(nextRain?.date).toBe(day(3));
    expect(series.find((d) => d.date === day(1))?.levelL).toBe(50);
  });

  it('accounts for every litre', () => {
    const rain = weatherWith({ '-9': 14, '-7': 3, '-6': 8, '-2': 25, 1: 6, 5: 11 }, { 0: 90 });
    const waterings = [from(60, day(-8)), from(90, day(-5)), from(75, day(-1)), from(20, TODAY)];
    const { series } = levelOf([shed, butt()], hourly(rain, TODAY, { 7: 2, 16: 6 }), waterings);
    expect(series.map((d) => d.date)).toEqual(series.map((_, i) => day(i - 10)));
    let before = 100;
    for (const { levelL, caughtL, drawnL, laterL = 0 } of series) {
      expect(levelL).toBeCloseTo(before + caughtL - drawnL, 5);
      expect(levelL).toBeGreaterThanOrEqual(0);
      expect(levelL).toBeLessThanOrEqual(200);
      before = levelL + laterL;
    }
    expect(series.filter((d) => d.laterL !== undefined)).toMatchObject([{ when: 'today' }]);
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
