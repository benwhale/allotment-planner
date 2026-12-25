import { describe, expect, it } from 'vitest';
import { addDays } from '../dates';
import type { ISODate, Plot, Structure, WateringEvent, WeatherDay } from '../types';
import {
  type Butt,
  buttLevels,
  lastButt,
  levelCorrected,
  levelResized,
  levelSeen,
  noWeather,
  usualSource,
} from '.';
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
/** Taken off the plan at noon. */
const goneOn = (date: ISODate, one: Structure): Structure => ({
  ...one,
  deletedAt: Date.parse(`${date}T12:00:00Z`),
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
  removed: Structure[] = [],
) {
  const timeline = timelineOf({ weather, today: TODAY, hour, timeZone: 'UTC' });
  return buttLevels({ structures, removed, waterings, timeline });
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
    // Of the 150 litres that were poured only 100 can have come out of it. The rain of the day on
    // which it was seen, and what is still to come, are not among what ran in.
    const rain = weatherWith({ '-5': 10, '-3': 10, 2: 10 });
    const seen = butt({ levelAt: day(-5) });
    const waterings = [from(70, day(-6)), from(150, day(-4))];
    const { since, levelL } = levelOf([shed, seen], rain, waterings);
    expect(since.caughtL).toBeCloseTo(30.4, 5);
    expect(since).toMatchObject({ drawnL: 100, missesRain: false });
    expect(levelL).toBeCloseTo(30.4, 5);
    // The weather starts ten days ago.
    const missing = (n: number) => levelOf([shed, butt({ levelAt: day(n) })]).since.missesRain;
    expect([missing(-11), missing(-12)]).toEqual([false, true]);
  });

  describe('once something is taken off the plan', () => {
    const rain = weatherWith({ '-5': 10, '-3': 10, 2: 10 }, { 2: 90 });
    const goneBefore = (one: Butt, removed: Structure, weather = rain) =>
      levelOf([one], weather, [], 12, [removed]);

    it('keeps the rain that its roof brought until then', () => {
      const level = goneBefore(butt(), goneOn(day(-4), shed));
      expect(level.levelL).toBeCloseTo(100 + 30.4, 5);
      expect(level).toMatchObject({ roofM2: 0, nextRain: null });
      const half = goneBefore(butt({ roofAreaM2: 2 }), goneOn(day(-4), shed));
      expect(half.levelL).toBeCloseTo(100 + 15.2, 5);
      expect(half).toMatchObject({ roofM2: 0, nextRain: null });
      // Between two showers of one day.
      const showers = hourly(weatherWith(), day(-3), { 9: 5, 15: 5 });
      const level3 = goneBefore(butt(), goneOn(day(-3), shed), showers);
      expect(level3.levelL).toBeCloseTo(100 + 4.5 * 4 * 0.8, 5);
      // Before the butt was last seen it is in what was seen.
      expect(goneBefore(butt({ levelAt: day(-1) }), goneOn(day(-4), shed)).levelL).toBe(100);
    });

    it('keeps the share that another butt had until then', () => {
      const other = goneOn(day(-4), butt({ levelL: 0 }, 'other'));
      const found = levels([shed, butt()], rain, [], 12, [other]);
      expect([...found.keys()]).toEqual(['butt']);
      expect(found.get('butt')?.levelL).toBeCloseTo(100 + 15.2 + 30.4, 5);
      expect(found.get('butt')?.nextRain?.addsL).toBeCloseTo(30.4, 5);
      // The same goes for one with half of the roof to itself.
      const half = goneOn(day(-4), butt({ levelL: 0, roofAreaM2: 2 }, 'other'));
      const { levelL, roofM2 } = levelOf([shed, butt()], rain, [], 12, [half]);
      expect(levelL).toBeCloseTo(100 + 15.2 + 30.4, 5);
      expect(roofM2).toBe(4);
    });

    it('gets nothing from what is not a roof, or was never there', () => {
      const compost = { ...shed, kind: 'compost' } as const;
      for (const share of [{}, { roofAreaM2: 2 }]) {
        for (const things of [[compost, butt(share)], [butt(share)]]) {
          expect(levelOf(things, rain)).toMatchObject({ roofM2: 0, levelL: 100, nextRain: null });
        }
      }
      // A roof elsewhere has no name.
      const elsewhere = levelOf([butt({ roofStructureId: undefined, roofAreaM2: 4 })], rain);
      expect(elsewhere.levelL).toBeCloseTo(100 + 60.8, 5);
    });
  });

  it('uses no more in a day than there was in it', () => {
    // A round for all the beds, of which the butt gave what it had.
    const round = [from(70, day(-3)), from(730, day(-2))];
    const level = levelOf([shed, butt()], weatherWith(), round);
    expect(level).toMatchObject({ levelL: 0, since: { drawnL: 100 } });
    expect(level.useLPerDay).toBeCloseTo(100 / 14, 5);
    // Nobody knows how much was in it before it was seen, but no more than it holds.
    const before = levelOf([shed, butt()], weatherWith(), [from(730, day(-11))]);
    expect(before.useLPerDay).toBeCloseTo(200 / 14, 5);
    expect(before.since.drawnL).toBe(0);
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

describe('where the next watering comes from', () => {
  const pour = (n: number, sourceButtId?: string) => ({
    ...pouring(TODAY, 40, sourceButtId ? { sourceButtId } : {}),
    createdAt: n,
  });

  it('is where the last one came from', () => {
    const last = (...waterings: WateringEvent[]) =>
      lastButt(waterings, levels([shed, butt()]))?.structureId;
    expect(last(pour(2, 'butt'), pour(1))).toBe('butt');
    expect(last(pour(1, 'butt'), pour(2))).toBeUndefined();
    expect(last()).toBeUndefined();
    expect(last(pour(1, 'gone'))).toBeUndefined();
  });

  it('is the tap when there is not enough in the butt for all of the beds', () => {
    const defaults = { soil: 'loam', wateringMethod: 'can', canLitres: 10, hoseLitresPerMin: 12 };
    const bed = { bedId: 'bed', needLitres: 40, soakLitres: 60, wateredAreaM2: 3 };
    const fine = { ...bed, needLitres: 0 };
    const source = (levelL: number, ...beds: (typeof bed)[]) =>
      usualSource({ structureId: 'butt', levelL }, beds, defaults as Plot['defaults']);
    expect(source(40, bed)).toBe('butt');
    expect(source(39, bed)).toBeUndefined();
    // A bed that asks for nothing gets a soak of all that is in it.
    expect([source(100, bed, fine), source(99, bed, fine)]).toEqual(['butt', undefined]);
    expect(usualSource(undefined, [bed], defaults as Plot['defaults'])).toBeUndefined();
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

describe('what the user saw, once something from before is put right', () => {
  /** They look at half past twelve. */
  const at = (time: string) => Date.parse(`${TODAY}T${time}:00Z`);
  const looked = (seenL: number, before: WateringEvent[]): Butt => ({
    ...butt(levelSeen(butt(), seenL, NOON, before)),
    updatedAt: at('12:30'),
  });
  /** Taken out of it today, and written down at a time. */
  const taken = (litres: number, time = '09:00', over: Partial<WateringEvent> = {}) => ({
    ...from(litres, TODAY),
    createdAt: at(time),
    ...over,
  });
  /** What the app then says is in it. */
  const putRight = (one: Butt, was: WateringEvent[], is: WateringEvent[]) => {
    const levelL = levelCorrected(one, was, is, 'UTC');
    return levelOf([shed, { ...one, butt: { ...one.butt, levelL } }], undefined, is).levelL;
  };

  it('stays what they saw, whatever had been taken out by then', () => {
    const was = [taken(100)];
    const seen = looked(50, was);
    expect(putRight(seen, was, [taken(40)])).toBe(50);
    expect(putRight(seen, was, [taken(100, '09:00', { sourceButtId: undefined })])).toBe(50);
    expect(putRight(seen, was, [taken(100, '09:00', { date: day(-1) })])).toBe(50);
    expect(putRight(seen, was, [])).toBe(50);
    // It came from the tap, or was for another day, as far as anybody knew then.
    for (const over of [{ sourceButtId: undefined }, { date: day(-1) }]) {
      const elsewhere = [taken(100, '09:00', over)];
      expect(putRight(looked(50, []), elsewhere, was)).toBe(50);
    }
  });

  it('falls with what was taken out afterwards', () => {
    const [before, after] = [taken(30, '12:10'), taken(20, '12:50')];
    const seen = looked(100, [before]);
    expect(putRight(seen, [before, after], [before, after])).toBe(80);
    expect(putRight(seen, [before, after], [taken(10, '12:10'), taken(40, '12:50')])).toBe(60);
  });

  it('knows nothing of other days, other butts or a look at no known hour', () => {
    const seen = looked(100, []);
    const yesterday = [taken(30, '09:00', { date: day(-1) })];
    expect(levelCorrected(seen, yesterday, [], 'UTC')).toBe(100);
    const other = [taken(30, '09:00', { sourceButtId: 'another' })];
    expect(levelCorrected(seen, other, [], 'UTC')).toBe(100);
    // All of that day may have come before it.
    const { levelHour: _, ...rest } = looked(100, [taken(30, '18:00')]).butt;
    const some = { ...seen, butt: rest };
    expect(levelCorrected(some, [taken(30, '18:00')], [], 'UTC')).toBe(100);
    expect(levelCorrected(seen, [taken(500)], [], 'UTC')).toBe(0);
  });

  it('is the same share of another size', () => {
    const before = [taken(40)];
    const resized = (capacityL: number) => {
      const seen = looked(100, before);
      const levelL = levelResized(seen, capacityL, before, 'UTC');
      return levelOf(
        [shed, { ...seen, butt: { ...seen.butt, capacityL, levelL } }],
        undefined,
        before,
      );
    };
    expect([100, 200, 1000].map((size) => resized(size).levelL)).toEqual([50, 100, 500]);
  });
});
