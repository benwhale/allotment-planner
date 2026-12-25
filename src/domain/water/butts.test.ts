import { describe, expect, it } from 'vitest';
import { addDays } from '../dates';
import type { ISODate, Structure, WateringEvent, WeatherDay } from '../types';
import { type Butt, buttLevels, levelSeen, noWeather, usualButt } from '.';
import { hourly, meta, pouring, steady, timelineOf } from './fixtures/build';

const TODAY = '2026-06-15';
const day = (n: number): ISODate => addDays(TODAY, n);
const NOON = { date: TODAY, hour: 12 };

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
  const timeline = timelineOf({ weather, today: TODAY, hour, timeZone: 'UTC' });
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
    const seen = butt(levelSeen(other, 15.2, NOON, []), 'other');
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

  it('says what has come and gone since it was last seen', () => {
    // Of the 150 litres that were poured there were only 100 in it, by the estimate. The rain of
    // the day on which it was seen, and what is still to come, are not among what ran in.
    const rain = weatherWith({ '-5': 10, '-3': 10, 2: 10 });
    const seen = butt({ levelAt: day(-5) });
    const waterings = [from(70, day(-6)), from(150, day(-4))];
    const { since, levelL } = levelOf([shed, seen], rain, waterings);
    expect(since.caughtL).toBeCloseTo(30.4, 5);
    expect(since).toMatchObject({ drawnL: 150, missesRain: false });
    expect(levelL).toBeCloseTo(30.4, 5);
    // The weather starts ten days ago.
    const missing = (n: number) => levelOf([shed, butt({ levelAt: day(n) })]).since.missesRain;
    expect([missing(-11), missing(-12)]).toEqual([false, true]);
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

  it('says how much of the next good rain has nowhere to go', () => {
    const rain = weatherWith({ 2: 20 }, { 2: 90 }); // 62.4 litres off the shed
    expect(levelOf([shed, butt()], rain).nextRain?.spillsL).toBeCloseTo(0, 5);
    const nearlyFull = levelOf([shed, butt({ levelL: 180 })], rain).nextRain;
    expect(nearlyFull?.addsL).toBeCloseTo(20, 5);
    expect(nearlyFull?.spillsL).toBeCloseTo(42.4, 5);
    // What one has no room for goes into the next.
    const two = levels([shed, butt({ levelL: 200 }), butt({ levelL: 150 }, 'other')], rain);
    expect(two.get('butt')?.nextRain).toMatchObject({ addsL: 0 });
    expect(two.get('butt')?.nextRain?.spillsL).toBeCloseTo(12.4, 5);
    expect(two.get('other')?.nextRain?.spillsL).toBeCloseTo(12.4, 5);

    // Of a wet day, only the rain that is still to come can be saved from running over.
    const showers = hourly(weatherWith({}, { 0: 90 }), TODAY, { 9: 10, 15: 5 });
    const full = levelOf([shed, butt({ levelL: 200 })], showers).nextRain;
    expect(full).toMatchObject({ date: TODAY, addsL: 0 });
    expect(full?.spillsL).toBeCloseTo(5 * 4 * 0.8, 5);
  });

  it('counts what was drawn from it when there is no weather to go by', () => {
    const waterings = [from(30, day(-4)), from(20, TODAY), from(99, day(-12))];
    const seen = buttLevels({
      structures: [shed, butt()],
      waterings,
      timeline: noWeather(TODAY, 'UTC'),
    }).get('butt');
    expect(seen).toMatchObject({ levelL: 50, roofM2: 4, nextRain: null, series: [] });
    // The first of the three came before the level was seen.
    expect(seen?.since).toEqual({ caughtL: 0, drawnL: 50, missesRain: true });
    expect(seen?.useLPerDay).toBeCloseTo((30 + 20 + 99) / 14, 5);
    expect(seen?.daysUntilEmpty).toBeNull();
    const empty = buttLevels({
      structures: [butt({ levelL: 5 })],
      waterings: [],
      timeline: noWeather(TODAY),
    }).get('butt');
    expect(empty).toMatchObject({ levelL: 5, daysUntilEmpty: 0 });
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

  describe('on the day that the level was seen', () => {
    /** On a roof of 4 square metres that is wet already, 5 mm more are 16 litres. */
    const WET_5_MM = 5 * 4 * 0.8;
    const showers = (date: ISODate) =>
      hourly(weatherWith({ 3: 10 }, { 0: 90, 3: 90 }), date, { 9: 5, 15: 5 });
    const seen = (levelHour?: number, date = day(-3), id = 'butt') =>
      butt({ levelL: 50, levelAt: date, ...(levelHour !== undefined && { levelHour }) }, id);

    it('counts the rain that came later', () => {
      const level = (levelHour: number) =>
        levelOf([shed, seen(levelHour)], showers(day(-3))).levelL;
      expect(level(0)).toBeCloseTo(50 + 9.5 * 4 * 0.8, 5);
      expect(level(9)).toBeCloseTo(50 + 9.5 * 4 * 0.8, 5);
      expect(level(10)).toBeCloseTo(50 + WET_5_MM, 5);
      expect(level(16)).toBe(50);
    });

    it('takes the level to hold all of it when nobody knows the hours', () => {
      expect(levelOf([shed, seen()], showers(day(-3))).levelL).toBe(50);
      expect(levelOf([shed, seen(10)], weatherWith({ '-3': 10 })).levelL).toBe(50);
    });

    it('promises the rain that is still to come, and has it in the level once it has fallen', () => {
      const noon = levelOf([shed, seen(10, TODAY)], showers(TODAY));
      expect(noon).toMatchObject({ levelL: 50, since: { caughtL: 0 } });
      expect(noon.nextRain).toMatchObject({ date: TODAY, mm: 5 });
      expect(noon.nextRain?.addsL).toBeCloseTo(WET_5_MM, 5);
      expect(noon.series.find((d) => d.date === day(1))?.levelL).toBeCloseTo(50 + WET_5_MM, 5);
      const evening = levelOf([shed, seen(10, TODAY)], showers(TODAY), [], 18);
      expect(evening.levelL).toBeCloseTo(50 + WET_5_MM, 5);
      expect(evening.since.caughtL).toBeCloseTo(WET_5_MM, 5);
    });

    it('promises none when nobody knows in which hour it was seen', () => {
      const { nextRain, series } = levelOf([shed, seen(undefined, TODAY)], showers(TODAY));
      expect(nextRain?.date).toBe(day(3));
      expect(series.find((d) => d.date === day(1))?.levelL).toBe(50);
    });

    it('has room for that rain, whatever was drawn before', () => {
      const waterings = [from(120, TODAY)];
      const looked = butt(levelSeen(butt(), 150, { date: TODAY, hour: 10 }, waterings));
      const { levelL } = levelOf([shed, looked], showers(TODAY), waterings, 18);
      expect(levelL).toBeCloseTo(150 + WET_5_MM, 5);
    });

    it('shares each shower between the butts that were there', () => {
      // The one beside it was looked at between the showers. It had its half of the first one too.
      const first = seen(8);
      const second = seen(12, day(-3), 'other');
      expect(pair(first, second, showers(day(-3)))).toEqual([50 + 7.2 + 8, 50 + 8]);
      // One that came between them had none of the first.
      const added = addedOn(day(-3), butt({ levelAt: day(-3), levelHour: 9, levelL: 0 }, 'other'));
      const rain = hourly(weatherWith(), day(-3), { 6: 5, 15: 5 });
      expect(pair(first, added, rain)).toEqual([50 + 8, 8]);
      expect(pair(butt({ levelL: 0 }), added, rain)).toEqual([14.4 + 8, 8]);
    });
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

describe('usualButt', () => {
  const pour = (n: number, sourceButtId?: string) => ({
    ...pouring(TODAY, 40, sourceButtId ? { sourceButtId } : {}),
    createdAt: n,
  });
  const usual = (levelL: number, ...waterings: WateringEvent[]) =>
    usualButt(waterings, levels([shed, butt({ levelL, levelAt: TODAY })]), 10)?.name;

  it('is the one that the last watering came from', () => {
    expect(usual(100, pour(2, 'butt'), pour(1))).toBe('Thing');
    expect(usual(100, pour(1, 'butt'), pour(2))).toBeUndefined();
    expect(usual(100)).toBeUndefined();
    expect(usual(100, pour(1, 'gone'))).toBeUndefined();
  });

  it('is the tap once there is no can left in it', () => {
    expect(usual(10, pour(1, 'butt'))).toBe('Thing');
    expect(usual(9, pour(1, 'butt'))).toBeUndefined();
  });
});

describe('levelSeen', () => {
  it('sets the estimate to what the user sees, whatever was drawn that day', () => {
    const before = [from(30, TODAY)];
    const seen = butt(levelSeen(butt(), 120, NOON, before));
    expect(levelOf([shed, seen], undefined, before).levelL).toBe(120);
    expect(levelOf([shed, seen], undefined, [...before, from(10, TODAY)]).levelL).toBe(110);
    // Even when that watering turns out to be a mistake.
    const full = butt(levelSeen(butt(), 500, NOON, before));
    expect(levelOf([shed, full], undefined, before).levelL).toBe(200);
    expect(levelOf([shed, full]).levelL).toBe(200);
  });
});
