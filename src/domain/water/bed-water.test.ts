import { describe, expect, it } from 'vitest';
import { builtInCatalogue, builtInCrops } from '../../data/crops';
import { kcFallback } from '../../data/tables/kc-fallback';
import { addDays, daysBetween } from '../dates';
import { influencesOnBed } from '../influences';
import { tasksForPlanting } from '../schedule';
import type {
  Crop,
  Harvest,
  ISODate,
  Observation,
  Planting,
  Plot,
  SoilCheck,
  Tree,
  WateringEvent,
} from '../types';
import {
  type BedWater,
  type BedWaterInput,
  byDryness,
  canWaitForRain,
  computeBedWater,
  computePlotWater,
  patientWords,
  plotInfluences,
  resolveWatering,
  stateOn,
  thirstOn,
  wateringAdvice,
} from '.';
import { type ColumnDay, isThirsty } from './column';
import {
  amend,
  at,
  cropOf,
  felt,
  hourly,
  makeBed,
  makePlanting,
  meta,
  pouring,
  steady,
  timelineOf,
} from './fixtures/build';

const TODAY = '2026-07-15';
const ago = (days: number) => addDays(TODAY, -days);
const MONTH = { from: ago(40), to: addDays(TODAY, 14), today: TODAY };

/** Potatoes in full growth: 1.15 × ET0, 40 cm of loam, so about 62 mm in reach. */
const potatoes = makePlanting({ actual: { plantOut: ago(70) } });
/** The soil was drenched this many days ago, and it has been dry since. */
const dryFor = (days: number) =>
  steady({ ...MONTH, rain: { [ago(days + 1)]: 80, [ago(days)]: 80 } });

function run(over: Partial<BedWaterInput> = {}) {
  const water = computeBedWater({
    bed: makeBed(),
    plantings: [potatoes],
    cropOf,
    weather: dryFor(5),
    today: TODAY,
    ...over,
  });
  if (!water) throw new Error('no weather');
  return water;
}

describe('a dry spell', () => {
  it('takes a bed from wet through fine and soon to today', () => {
    const states = [0, 2, 4, 14].map((days) => run({ weather: dryFor(days) }).state);
    expect(states).toEqual(['wet', 'fine', 'soon', 'today']);
  });

  it('loses what the crop drinks', () => {
    // Three days at 4 mm × 1.15, before stress begins.
    expect(run({ weather: dryFor(3) }).depletionMm).toBeCloseTo(3 * 4 * 1.15, 1);
  });

  it('slows down as the soil runs out, and never empties past empty', () => {
    const water = run({ weather: dryFor(35) });
    const used = water.series.filter((d) => d.when === 'past').map((d) => d.usedMm);
    expect(used.at(-1)).toBeLessThan((used.at(-30) ?? 0) / 3);
    expect(water.depletionMm).toBeLessThanOrEqual(water.tawMm);
    expect(water.dryness).toBeGreaterThan(1.5);
    expect(water.dryness).toBeLessThanOrEqual(2);
  });

  it('dries out as a plain FAO-56 bucket does, through a heatwave and out again', () => {
    // Full grown for the whole time: 1.15 × ET0 from 70 cm of loam.
    const tomatoes = makePlanting({ cropId: 'tomato', actual: { plantOut: ago(112) } });
    const et0 = (daysAgo: number) => (daysAgo > 20 ? 2.5 : daysAgo > 10 ? 6.5 : 1.5);
    const weather = dryFor(28).map((d) => ({ ...d, et0Mm: et0(daysBetween(d.date, TODAY)) }));
    const water = run({ plantings: [tomatoes], weather });

    const taw = 70 * 1.55;
    let [gone, usual] = [0, et0(27) * 1.15];
    for (let day = 27; day >= 0; day--) {
      const wanted = et0(day) * 1.15;
      usual += (wanted - usual) / 7;
      const easy = (0.4 + 0.04 * (5 - usual)) * taw;
      gone += wanted * Math.min(1, (taw - gone) / (taw - easy));
    }
    expect(gone).toBeGreaterThan(65);
    expect(Math.abs(water.depletionMm - gone)).toBeLessThan(0.5);
  });

  it('says how many days are left, and what a good soak would take', () => {
    const water = run({ weather: dryFor(2) });
    expect(water.daysUntilWater).toBeGreaterThan(1);
    expect(
      water.series.find((d) => d.date === addDays(TODAY, water.daysUntilWater ?? 0))?.dryness,
    ).toBeGreaterThanOrEqual(1);
    expect(water.needLitres).toBe(0);
    // 3.6 m² short of 9.2 mm, with a tenth lost on the way.
    expect(water.soakLitres).toBeCloseTo((9.2 * 3.6) / 0.9, 0);
    const dry = run({ weather: dryFor(14) });
    expect(dry.daysUntilWater).toBe(0);
    expect(dry.needLitres).toBeCloseTo((25 * 3.6) / 0.9, 5); // one session's worth
  });

  it('explains itself', () => {
    const { reasons } = run({ weather: dryFor(9) });
    expect(reasons).toContainEqual({ kind: 'rain', mm: 0, days: 9 });
    expect(reasons.map((r) => r.kind)).toEqual(['rain', 'et']);
  });

  it('goes back to when the bed was last comfortable, once it has long been short', () => {
    const weather = dryFor(35).map((d) => (d.date === ago(5) ? { ...d, rainMm: 6 } : d));
    const { reasons, series } = run({ weather });
    const rain = reasons.find((r) => r.kind === 'rain');
    expect(rain?.mm).toBe(6);
    expect(rain?.days).toBeGreaterThan(25);
    const before = series.find((d) => d.date === ago(rain?.days ?? 0));
    expect(before?.dryness).toBeLessThanOrEqual(0.5);
    // In the last fortnight it could only use what fell, which would explain nothing.
    expect(reasons.find((r) => r.kind === 'et')?.mm).toBeGreaterThan(30);
  });

  it('still names a watering that made a dry bed comfortable for a while', () => {
    const { reasons } = run({ weather: dryFor(35), waterings: [pouring(ago(9), 60)] });
    expect(reasons).toContainEqual({ kind: 'rain', mm: 0, days: 14 });
    expect(reasons).toContainEqual({ kind: 'watered', litres: 60, date: ago(9) });
  });
});

describe('rain', () => {
  it('a wet week fills the soil and the surplus drains away', () => {
    const rain = Object.fromEntries([1, 2, 3, 4, 5, 6].map((d) => [ago(d), 15]));
    const water = run({ weather: steady({ ...MONTH, rain }) });
    expect(water).toMatchObject({ state: 'wet', needLitres: 0, confidence: 'high' });
    expect(water.depletionMm).toBeCloseTo(4 * 1.15, 1);
    expect(water.reasons).toContainEqual({ kind: 'rain', mm: 90, days: 7 });
  });

  it('light showers wet the leaves, not the roots', () => {
    const showers = Object.fromEntries([1, 2, 3, 4].map((d) => [ago(d), 1.5]));
    const wetted = steady({ ...MONTH, rain: { [ago(5)]: 80, ...showers } });
    expect(run({ weather: wetted }).depletionMm).toBeCloseTo(run().depletionMm, 5);
  });

  it('runs off clay when it is very heavy', () => {
    const storm = steady({ ...MONTH, rain: { [ago(1)]: 45 } });
    const loss = (soil: 'silt' | 'clay') =>
      run({ bed: makeBed({ soil }), weather: storm }).depletionMm;
    expect(loss('clay')).toBeGreaterThan(loss('silt') + 5);
  });

  it('takes the rain gauge over the weather service', () => {
    const weather = steady({ ...MONTH, rain: { [ago(1)]: 25 } });
    const reading = { ...meta(), plotId: 'plot', date: ago(1), mm: 0 };
    const measured = run({ weather, rainReadings: [reading] });
    expect(measured.depletionMm).toBeGreaterThan(run({ weather }).depletionMm + 20);
    expect(measured.series.find((d) => d.date === ago(1))).toMatchObject({
      rainMm: 0,
      rainSource: 'gauge',
    });
  });
});

describe('watering', () => {
  it('a good soak brings the bed back to wet', () => {
    const before = run({ weather: dryFor(6) });
    const after = run({
      weather: dryFor(6),
      waterings: [pouring(TODAY, before.needLitres, { kind: 'soak' })],
    });
    expect(before.needLitres).toBeGreaterThan(0);
    expect(after).toMatchObject({ state: 'wet', needLitres: 0 });
    expect(after.reasons[0]).toEqual({
      kind: 'watered',
      litres: Math.round(before.needLitres),
      date: TODAY,
    });
  });

  it('a good soak is enough however dry it was, and is not asked for again next day', () => {
    for (const days of [10, 14, 21, 35]) {
      const weather = dryFor(days);
      const before = run({ weather });
      const soak = pouring(TODAY, before.needLitres, { kind: 'soak' });
      expect(before.state).toBe('today');
      expect(run({ weather, waterings: [soak] })).toMatchObject({ state: 'wet', needLitres: 0 });
      const tomorrow = run({ weather, waterings: [soak], today: addDays(TODAY, 1) });
      expect(['wet', 'fine']).toContain(tomorrow.state);
      expect(tomorrow.depletionMm).toBeGreaterThan(before.depletionMm - 25); // still dry below
    }
  });

  it('one soak is enough for shallow and deep roots together', () => {
    const left = { type: 'rect', x: 0, y: 0, w: 150, h: 120 } as const;
    const plantings = [
      makePlanting({ cropId: 'lettuce', actual: { plantOut: ago(40) }, region: left }),
      makePlanting({
        cropId: 'tomato',
        actual: { plantOut: ago(80) },
        region: { ...left, x: 150 },
      }),
    ];
    const weather = dryFor(30);
    const before = run({ plantings, weather });
    expect(before.plantings.map((p) => p.state)).toEqual(['today', 'today']);
    const soaked = run({ plantings, weather, waterings: [pouring(TODAY, before.needLitres)] });
    expect(soaked.plantings.some((p) => p.state === 'today' || p.state === 'soon')).toBe(false);
  });

  it('runs short again at once when the subsoil never recovered', () => {
    const soaked = (weather: BedWaterInput['weather']) =>
      run({ weather, waterings: [pouring(ago(12), 100)] }).series;
    const series = soaked(dryFor(35));
    const since = series.filter((d) => d.date >= ago(12) && d.date <= TODAY).map((d) => d.dryness);
    expect(since[0]).toBeLessThan(0.4);
    expect([...since].sort((x, y) => x - y)).toEqual(since);
    expect(since[4]).toBeLessThan(1); // four good days
    // Then there is nothing below to fall back on, unlike on a bed that was only dry for a week.
    expect(since[8]).toBeGreaterThan(1.8);
    const moister = soaked(dryFor(18)).find((d) => d.date === ago(4));
    expect(moister?.dryness).toBeLessThan(1.5);
  });

  it('a sprinkle on parched ground is not a drink', () => {
    const weather = dryFor(25);
    const parched = run({ weather });
    const given = (mm: number) =>
      run({ weather, waterings: [pouring(TODAY, (mm * 3.6) / 0.9)] }).dryness;
    expect(given(1)).toBeGreaterThan(1.5);
    expect(given(2)).toBeGreaterThan(1.2);
    expect(given(2)).toBeLessThan(parched.dryness);
    expect(given(6)).toBeLessThan(0.9); // more than a day's drink
    // Drizzle that brings less than plants drink leaves them short, day after day.
    const drizzle = Object.fromEntries(Array.from({ length: 14 }, (_, d) => [ago(d), 2]));
    const damp = steady({ ...MONTH, rain: { [ago(29)]: 80, ...drizzle } });
    expect(run({ weather: damp }).state).toBe('today');
  });

  it('comes to the same can by can as all at once', () => {
    const plantings = [
      makePlanting({ cropId: 'tomato', actual: { plantOut: ago(75) } }),
      makePlanting({
        cropId: 'lettuce',
        methodId: 'plants',
        actual: { plantOut: ago(3) },
        region: { type: 'rect', x: 0, y: 0, w: 100, h: 120 },
      }),
    ];
    const weather = dryFor(20);
    const cans = Array.from({ length: 10 }, () => pouring(TODAY, 10));
    const each = run({ plantings, weather, waterings: cans });
    const together = run({ plantings, weather, waterings: [pouring(TODAY, 100)] });
    for (const [i, planting] of each.plantings.entries()) {
      expect(planting.dryness).toBeCloseTo(together.plantings[i]?.dryness ?? 9, 5);
    }
  });

  it('new plants beside deep roots get their share of a soak', () => {
    const plantings = [
      makePlanting({ cropId: 'tomato', actual: { plantOut: ago(75) } }),
      makePlanting({
        cropId: 'lettuce',
        methodId: 'plants',
        actual: { plantOut: ago(3) },
        region: { type: 'rect', x: 0, y: 0, w: 60, h: 60 },
      }),
    ];
    for (const [days, et0Mm] of [
      [14, 4],
      [21, 4],
      [21, 3],
    ] as const) {
      const weather = dryFor(days).map((d) => ({ ...d, et0Mm }));
      const before = run({ plantings, weather });
      expect(before.state).toBe('today');
      const soaked = run({ plantings, weather, waterings: [pouring(TODAY, before.needLitres)] });
      expect(soaked).toMatchObject({ needLitres: 0 });
      expect(['wet', 'fine']).toContain(soaked.state);
    }
  });

  it('asks only for what the thirsty plants need, and gives it to them first', () => {
    const tomatoes = makePlanting({ cropId: 'tomato', actual: { plantOut: ago(75) } });
    const lettuces = makePlanting({
      cropId: 'lettuce',
      methodId: 'plants',
      actual: { plantOut: ago(8) },
      region: { type: 'rect', x: 0, y: 0, w: 60, h: 120 },
    });
    const plantings = [tomatoes, lettuces];
    const dry = run({ plantings, weather: dryFor(4) });
    const [thirsty, fine] = dry.plantings;
    expect(thirsty).toMatchObject({ plantingId: lettuces.id, state: 'today' });
    expect(fine).toMatchObject({ plantingId: tomatoes.id, state: 'fine', needLitres: 0 });
    expect(dry.needLitres).toBeCloseTo(thirsty?.needLitres ?? 0, 5);
    expect(dry.needLitres).toBeLessThan(dry.soakLitres / 3);
    expect(dry.wateredAreaM2).toBeCloseTo(thirsty?.areaM2 ?? 0, 5);

    const given = (litres: number) =>
      run({ plantings, weather: dryFor(4), waterings: [pouring(TODAY, litres)] });
    const watered = given(dry.needLitres);
    expect(['wet', 'fine']).toContain(watered.state);
    expect(watered.needLitres).toBe(0);
    const tomatoesThen = watered.plantings.find((p) => p.plantingId === tomatoes.id);
    expect(tomatoesThen?.dryness).toBeCloseTo(fine?.dryness ?? 9, 5);
    // What is over goes to the others.
    const more = given(dry.needLitres + 20).plantings.find((p) => p.plantingId === tomatoes.id);
    expect(more?.dryness).toBeLessThan(fine?.dryness ?? 0);
  });

  it('includes plants that are half-way to being thirsty, while the can is out', () => {
    const half = { type: 'rect', x: 0, y: 0, w: 150, h: 120 } as const;
    const lettuces = makePlanting({
      cropId: 'lettuce',
      actual: { plantOut: ago(50) },
      region: half,
    });
    const parsnips = makePlanting({
      cropId: 'parsnip',
      actual: { sowDirect: ago(100) },
      region: { ...half, x: 150 },
    });
    const needs = (days: number) => {
      const water = run({ plantings: [lettuces, parsnips], weather: dryFor(days) });
      const of = (id: string) => water.plantings.find((p) => p.plantingId === id);
      return [of(lettuces.id), of(parsnips.id)] as const;
    };
    const [early, late] = [needs(3), needs(5)];
    expect(early[0]?.state).toBe('soon');
    expect(early[1]?.dryness).toBeLessThan(0.5);
    expect(early[1]?.needLitres).toBe(0);
    expect(late[1]?.state).toBe('fine');
    expect(late[1]?.dryness).toBeGreaterThan(0.5);
    expect(late[1]?.needLitres).toBeGreaterThan(20);
  });

  it('on an empty bed gets the ground ready as well as rain does', () => {
    const yesterday = ago(1);
    const rain = { [ago(8)]: 80, [ago(7)]: 80 };
    for (const [method, et0Mm] of [
      ['sowDirect', 2],
      ['sowDirect', 3],
      ['plantOut', 4],
    ] as const) {
      const lettuce = makePlanting({
        cropId: 'lettuce',
        methodId: method === 'sowDirect' ? 'direct-sow' : 'plants',
        actual: { [method]: TODAY },
      });
      const dry = { plantings: [lettuce], weather: steady({ ...MONTH, et0Mm, rain }) };
      const poured = run({ ...dry, waterings: [pouring(yesterday, 60)] });
      const rained = run({
        ...dry,
        weather: steady({ ...MONTH, et0Mm, rain: { ...rain, [yesterday]: 15 } }),
      });
      expect(run(dry).state).toBe('today');
      expect(poured.dryness).toBeCloseTo(rained.dryness, 5);
      expect(poured.dryness).toBeLessThan(0.8);
    }
    // And a good soak on an empty bed is one that a seedbed would call good.
    const empty = run({ plantings: [], weather: steady({ ...MONTH, rain }) });
    expect((empty.soakLitres * 0.9) / 3.6).toBeGreaterThan(8);
  });

  it('a light watering helps by as much as it brought', () => {
    const watered = run({ waterings: [pouring(TODAY, 20)] });
    expect(run().depletionMm - watered.depletionMm).toBeCloseTo((20 * 0.9) / 3.6, 5);
    expect(watered.series.find((d) => d.when === 'today')).toMatchObject({ wateredLitres: 20 });
  });

  it('goes on the plants, not on the bare half of the bed', () => {
    const half = makePlanting({
      actual: { plantOut: ago(70) },
      region: { type: 'rect', x: 0, y: 0, w: 150, h: 120 },
    });
    const dry = run({ plantings: [half] });
    const watered = run({ plantings: [half], waterings: [pouring(TODAY, 20)] });
    expect(dry.wateredAreaM2).toBeCloseTo(1.8, 5);
    expect(dry.depletionMm - watered.depletionMm).toBeCloseTo((20 * 0.9) / 1.8, 5);
  });

  it('counts ground under two plantings once', () => {
    const lettuce = () => makePlanting({ cropId: 'lettuce', actual: { plantOut: ago(50) } });
    const alone = run({ plantings: [lettuce()] });
    const twice = run({ plantings: [lettuce(), lettuce()] });
    expect(twice.wateredAreaM2).toBeCloseTo(3.6, 5);
    expect(twice.soakLitres).toBeCloseTo(alone.soakLitres, 5);
    const drink = [pouring(TODAY, 20)];
    expect(run({ plantings: [lettuce(), lettuce()], waterings: drink }).depletionMm).toBeCloseTo(
      run({ plantings: [lettuce()], waterings: drink }).depletionMm,
      5,
    );
    // Lettuces over half of a bed of parsnips.
    const parsnips = makePlanting({ cropId: 'parsnip', actual: { sowDirect: ago(90) } });
    const between = { ...lettuce(), region: { type: 'rect', x: 0, y: 0, w: 150, h: 120 } as const };
    const mixed = run({ plantings: [parsnips, between] });
    expect(mixed.wateredAreaM2).toBeCloseTo(3.6, 1);
    expect(mixed.plantings.find((p) => p.cropId === 'lettuce')?.areaM2).toBeCloseTo(0.9, 1);
  });

  it('ignores other beds and tomorrow', () => {
    const elsewhere = [pouring(TODAY, 50, { bedId: 'other' }), pouring(addDays(TODAY, 1), 50)];
    expect(run({ waterings: elsewhere })).toEqual(run());
  });
});

describe('covers and mulch', () => {
  it('a tunnel keeps rain off and slows drying', () => {
    const weather = steady({ ...MONTH, rain: { [ago(1)]: 90 } });
    const covered = run({ weather, bed: makeBed({ cover: 'polytunnel' }) });
    expect(run({ weather }).state).toBe('wet');
    expect(covered.state).toBe('today');
    expect(covered.reasons).toContainEqual({ kind: 'cover', cover: 'polytunnel' });
    expect(covered.reasons.some((r) => r.kind === 'rain')).toBe(false);
  });

  it.each(['cloche', 'coldframe', 'polytunnel', 'greenhouse'] as const)(
    'rain does not get into a %s',
    (cover) => {
      const weather = steady({ ...MONTH, rain: { [ago(1)]: 90 } });
      const water = run({ weather, bed: makeBed({ cover }) });
      expect(water.state).toBe('today');
      expect(water.reasons).toContainEqual({ kind: 'cover', cover });
    },
  );

  it.each(['fleece', 'mesh'] as const)('rain does get through %s', (cover) => {
    const weather = steady({ ...MONTH, rain: { [ago(1)]: 90 } });
    expect(run({ weather, bed: makeBed({ cover }) }).state).toBe('wet');
  });

  it('only counts from the day it went on', () => {
    const cloche = { kind: 'covered', cover: 'cloche' } as const;
    const bed = makeBed({ cover: 'cloche' }); // as the repository leaves it
    const wetWeek = steady({ ...MONTH, rain: { [ago(6)]: 80 } });
    const after = run({
      bed,
      weather: wetWeek,
      amendments: [amend(ago(3), cloche.kind, { cover: cloche.cover })],
    });
    const before = run({
      bed,
      weather: wetWeek,
      amendments: [amend(ago(20), cloche.kind, { cover: cloche.cover })],
    });
    expect(after.dryness).toBeLessThan(before.dryness);
    const off = run({
      bed: makeBed(),
      weather: wetWeek,
      amendments: [
        amend(ago(20), cloche.kind, { cover: cloche.cover }),
        amend(ago(8), 'uncovered'),
      ],
    });
    expect(off.depletionMm).toBeCloseTo(run({ weather: wetWeek }).depletionMm, 0);
  });

  it('a bed that came to the app with its cover on was always covered', () => {
    const weather = steady({ ...MONTH, rain: { [ago(6)]: 90 } });
    const bed = makeBed({ cover: 'polytunnel' });
    const line = amend(ago(3), 'covered', { cover: 'polytunnel', createdAt: bed.createdAt + 5 });
    expect(run({ bed, weather, amendments: [line] }).state).toBe('today');
    const later = { ...line, createdAt: bed.createdAt + 86_400_000 };
    expect(run({ bed, weather, amendments: [later] }).dryness).toBeLessThan(1);
  });

  it('a tunnel on the map counts as a cover', () => {
    const roofed = run({
      weather: steady({ ...MONTH, rain: { [ago(1)]: 90 } }),
      influences: {
        roots: [],
        rainShadowFrac: 0,
        roof: { cover: 'polytunnel', frac: 1 },
        shadeByMonth: [],
      },
    });
    expect(roofed.reasons).toContainEqual({ kind: 'cover', cover: 'polytunnel' });
    expect(roofed.state).toBe('today');
  });

  it('mulch saves water while plants are small', () => {
    const small = makePlanting({ actual: { plantOut: ago(16) } });
    const bare = run({ plantings: [small] });
    const mulched = run({ plantings: [small], bed: makeBed({ mulch: 'straw' }) });
    expect(mulched.depletionMm).toBeLessThan(bare.depletionMm * 0.85);
    expect(mulched.reasons).toContainEqual({ kind: 'mulch' });
    const grown = run().depletionMm - run({ bed: makeBed({ mulch: 'straw' }) }).depletionMm;
    expect(grown).toBeLessThan(1);
  });
});

describe('soil and setting', () => {
  it('sand asks for water before clay, and shallow beds before deep ones', () => {
    const wait = (over: Parameters<typeof makeBed>[0]) =>
      run({ bed: makeBed(over), weather: dryFor(1) }).daysUntilWater ?? 99;
    expect(wait({ soil: 'sand' })).toBeLessThan(wait({ soil: 'clay' }));
    expect(wait({ soilDepthCm: 20 })).toBeLessThan(wait({}));
  });

  it('wind dries a bed and shade spares it', () => {
    const loss = (over: Partial<BedWaterInput>) => run(over).depletionMm;
    expect(loss({ bed: makeBed({ exposure: 'exposed' }) })).toBeGreaterThan(loss({}));
    const shaded = { roots: [], rainShadowFrac: 0, roof: null, shadeByMonth: Array(12).fill(0.5) };
    expect(loss({ influences: shaded })).toBeCloseTo(loss({}) * 0.8, 1);
  });
});

describe('a bed under the apple tree and one six metres away', () => {
  const apple: Tree = {
    ...meta(),
    id: 'apple',
    plotId: 'plot',
    name: 'Apple tree',
    x: 0,
    y: 0,
    canopyRadiusCm: 200,
    heightCm: 350,
    evergreen: false,
  };
  const around = { plot: { northBearingDeg: 0 }, trees: [apple], areas: [], structures: [] };
  const bedAt = (x: number, cropId = 'potato') => {
    const bed = makeBed({ shape: { type: 'rect', x, y: -50, w: 100, h: 100 } });
    const influences = { ...influencesOnBed(bed, around), shadeByMonth: [] }; // roots only
    const plantings = [makePlanting({ cropId, actual: { plantOut: ago(200) } })];
    return run({ bed, influences, plantings, weather: dryFor(3) });
  };
  const lostToTree = (cropId: string) =>
    (bedAt(-50, cropId).depletionMm - bedAt(600, cropId).depletionMm) / 3;

  it('loses about 1 mm a day more under the canopy, as in the worked example', () => {
    // 1.23 mm in all, and three quarters of the tree's roots are as deep as the potatoes'.
    expect(lostToTree('potato')).toBeCloseTo(1.23 * 0.75, 1);
  });

  it('loses more to the tree the deeper its crop roots', () => {
    const depthOf = (id: string) => cropOf(id)?.water.rootDepthCm ?? 0;
    expect(depthOf('parsnip')).toBeGreaterThan(depthOf('lettuce'));
    expect(lostToTree('parsnip')).toBeGreaterThan(lostToTree('lettuce') * 1.1);
  });

  it('names the tree and what it adds', () => {
    const tree = bedAt(-50).reasons.find((r) => r.kind === 'tree');
    expect(tree).toMatchObject({ treeId: 'apple' });
    expect(tree?.kind === 'tree' && tree.sharePct).toBeGreaterThan(13);
    expect(tree?.kind === 'tree' && tree.sharePct).toBeLessThan(25);
    expect(bedAt(600).reasons.some((r) => r.kind === 'tree')).toBe(false);
  });
});

describe('what grows there', () => {
  it('changing crops mid-season carries the state over without a jump', () => {
    const swap = ago(3);
    const early = makePlanting({ actual: { plantOut: ago(90), clear: swap } });
    const leeks = makePlanting({ cropId: 'leek', actual: { plantOut: swap }, methodId: 'sets' });
    const { series } = run({ plantings: [early, leeks], weather: dryFor(8) });
    const kept = (date: string) => series.find((d) => d.date === date);
    const leeksOnly = series.map((d) => d.dryness);
    // The day of the change is a day's drying on from the day before, though the new roots reach a
    // quarter as deep.
    const [before, after] = [kept(ago(4))?.dryness ?? 0, kept(swap)?.dryness ?? 0];
    expect(after).toBeGreaterThan(before);
    expect(after - before).toBeLessThan(0.4);
    expect(leeksOnly.every((d) => d >= 0 && d <= 2)).toBe(true);
  });

  it('an empty bed can be dry but asks for nothing', () => {
    const empty = run({ plantings: [], weather: dryFor(30) });
    expect(empty).toMatchObject({
      planted: false,
      state: 'fine',
      needLitres: 0,
      daysUntilWater: null,
    });
    expect(empty.dryness).toBeGreaterThan(0.4);
  });

  it('seed potatoes ask for nothing until their shoots are up, and say when that will be', () => {
    const planted = (daysAgo: number) =>
      run({
        plantings: [makePlanting({ actual: { plantOut: ago(daysAgo) } })],
        weather: dryFor(18),
      });
    expect(planted(17)).toMatchObject({
      state: 'fine',
      planted: false,
      needLitres: 0,
      daysUntilWater: 4,
      plantings: [{ state: 'fine', leaveDry: 'sprouting' }],
    });
    expect(planted(20)).toMatchObject({ state: 'fine', daysUntilWater: 1 });
    expect(planted(21)).toMatchObject({
      state: 'today',
      planted: true,
      daysUntilWater: 0,
      plantings: [{ state: 'today', leaveDry: null }],
    });
  });

  it('what is left dry does not hide what is thirsty beside it', () => {
    const half = { type: 'rect', x: 0, y: 0, w: 150, h: 120 } as const;
    const tubers = makePlanting({ actual: { plantOut: ago(10) }, region: half });
    const lettuces = makePlanting({
      cropId: 'lettuce',
      methodId: 'plants',
      actual: { plantOut: ago(50) },
      region: { ...half, x: 150 },
    });
    const water = (days: number, litres = 0) =>
      run({
        plantings: [tubers, lettuces],
        weather: dryFor(days),
        waterings: litres > 0 ? [pouring(TODAY, litres)] : [],
      });
    const order = [lettuces.id, tubers.id];
    const dry = water(18);
    expect(dry).toMatchObject({ state: 'today', planted: true });
    expect(dry.plantings.map((p) => p.plantingId)).toEqual(order);
    expect(dry.plantings[1]).toMatchObject({ state: 'fine', needLitres: 0 });
    expect(dry.wateredAreaM2).toBeCloseTo(1.8, 5);

    // The lettuces come first in the list and at the can, even when the potatoes are the drier.
    for (const [days, litres] of [
      [18, dry.needLitres],
      [2, 8],
    ] as const) {
      const [before, after] = [water(days), water(days, litres)];
      expect(after.plantings.map((p) => p.plantingId)).toEqual(order);
      expect(after.plantings[0]?.dryness).toBeLessThan(before.plantings[0]?.dryness ?? 0);
      expect(after.plantings[1]?.dryness).toBe(before.plantings[1]?.dryness);
    }
  });

  it('bulbs are left dry from the day of the job that says so', () => {
    const onion = builtInCrops.find((c) => c.id === 'onion') as Crop;
    const plan = {
      plantOut: { from: '2027-02-28', to: '2027-03-14' },
      firstHarvest: { from: '2027-06-28', to: '2027-08-21' },
    };
    const ways: Partial<Planting>[] = [
      { plan, actual: { plantOut: '2027-02-28' } },
      { plan, actual: { plantOut: '2027-03-14' } },
      { plan, actual: { plantOut: '2027-04-04' } }, // three weeks late
      { actual: { plantOut: '2027-03-20' } }, // growing before the app knew
      { actual: { plantOut: '2027-03-20' }, varietyId: 'centurion' }, // an early one
    ];
    for (const way of ways) {
      const sets = makePlanting({ cropId: 'onion', methodId: 'sets', ...way });
      const chosen = onion.varieties.find((v) => v.id === sets.varietyId);
      const jobs = tasksForPlanting(sets, { crop: onion, variety: chosen, today: '2027-05-01' });
      const stop = jobs.find((job) => job.title === 'Stop watering')?.window.from as ISODate;
      const on = (today: ISODate) =>
        run({
          plantings: [sets],
          cropOf: () => onion,
          weather: steady({ from: addDays(today, -40), to: addDays(today, 14), today }),
          today,
        });
      expect(on(addDays(stop, -1))).toMatchObject({ state: 'today', planted: true });
      expect(on(stop)).toMatchObject({
        state: 'fine',
        planted: false,
        needLitres: 0,
        // Nor does it count down to a watering that will never come.
        daysUntilWater: null,
        plantings: [{ leaveDry: 'ripening' }],
      });
    }
  });

  it('a crop whose season is over asks for none while it waits to be cleared', () => {
    const courgettes = makePlanting({
      cropId: 'courgette',
      methodId: 'indoor-sow',
      actual: { sowIndoors: '2026-04-20', plantOut: '2026-06-01' },
    });
    const on = (today: ISODate, over: Partial<BedWaterInput> = {}) =>
      run({
        plantings: [courgettes],
        cropOf: builtInCatalogue.crop,
        weather: steady({ from: addDays(today, -40), to: addDays(today, 14), today }),
        today,
        ...over,
      });
    expect(on('2026-08-20')).toMatchObject({ state: 'today', plantings: [{ leaveDry: null }] });
    expect(on('2026-11-05')).toMatchObject({
      state: 'fine',
      needLitres: 0,
      plantings: [{ leaveDry: 'over' }],
    });
    // Whoever picked some this week has a crop.
    const picked = { ...courgettes.actual, firstHarvest: '2026-07-20' };
    const harvests = [{ plantingId: courgettes.id, date: '2026-11-03' } as Harvest];
    const late = on('2026-11-05', {
      plantings: [{ ...courgettes, actual: picked }],
      harvests,
    });
    expect(late.plantings[0]?.leaveDry).toBeNull();
  });

  it('a plan nobody has carried out is not a crop yet', () => {
    const planned = makePlanting({ plan: { plantOut: { from: ago(30), to: ago(20) } } });
    expect(run({ plantings: [planned] }).planted).toBe(false);
    // With no plan and no dates it was there before the app was.
    expect(run({ plantings: [makePlanting()] }).planted).toBe(true);
    expect(run({ plantings: [makePlanting({ failed: true })] }).planted).toBe(false);
  });

  it('an annual is gone after its last harvest, and a perennial is not', () => {
    const picked = { plantOut: ago(70), lastHarvest: ago(5) };
    expect(run({ plantings: [makePlanting({ actual: picked })] }).planted).toBe(false);
    const rhubarb = makePlanting({ cropId: 'rhubarb', methodId: 'crowns', actual: picked });
    expect(run({ plantings: [rhubarb] }).planted).toBe(true);
  });

  it('a crop with no figures of its own drinks as much as a middling one', () => {
    const mystery = makePlanting({ cropId: 'mystery' });
    const day = run({ plantings: [mystery], weather: dryFor(2) }).series.at(-15);
    expect(day?.date).toBe(TODAY);
    expect(day?.usedMm).toBeCloseTo(4 * kcFallback.flexible.kc[1], 5);
  });

  it('a row drawn as a line still has roots in some ground', () => {
    const row = makePlanting({
      actual: { plantOut: ago(70) },
      region: {
        type: 'polygon',
        points: [
          [10, 60],
          [150, 60],
          [290, 60],
        ],
      },
    });
    const thirsty = run({ plantings: [row], weather: dryFor(14) });
    expect(thirsty.wateredAreaM2).toBeCloseTo(0.04, 5);
    expect(thirsty.needLitres).toBeGreaterThan(0);
    const watered = run({ plantings: [row], waterings: [pouring(TODAY, 5)] });
    expect(watered.series.every((d) => Number.isFinite(d.wateredMm))).toBe(true);
  });

  it('the thirstiest planting speaks for the bed', () => {
    const left = { type: 'rect', x: 0, y: 0, w: 150, h: 120 } as const;
    const lettuce = makePlanting({
      cropId: 'lettuce',
      actual: { plantOut: ago(40) },
      region: left,
    });
    const parsnip = makePlanting({
      cropId: 'parsnip',
      actual: { sowDirect: ago(90) },
      region: { ...left, x: 150 },
    });
    const water = run({ plantings: [parsnip, lettuce], weather: dryFor(5) });
    expect(water.plantings.map((p) => [p.cropId, p.state])).toEqual([
      ['lettuce', 'today'],
      ['parsnip', 'fine'],
    ]);
    expect(water.state).toBe('today');
  });

  it('new sowings live in the top few centimetres', () => {
    const carrots = makePlanting({
      cropId: 'parsnip',
      methodId: 'direct-sow',
      actual: { sowDirect: ago(2) },
    });
    const grown = run({ weather: dryFor(3) });
    const sown = run({ plantings: [carrots], weather: dryFor(3) });
    expect(grown.state).toBe('fine');
    expect(sown.state).toBe('today');
    expect(sown.plantings[0]?.young).toBe('sown');
    expect(sown.reasons).toContainEqual({
      kind: 'critical-stage',
      cropId: 'parsnip',
      stage: 'newly sown',
    });
    // A little water is enough to put it right.
    expect(sown.needLitres).toBeLessThan(60);
    const drink = [pouring(TODAY, sown.needLitres)];
    expect(run({ plantings: [carrots], weather: dryFor(3), waterings: drink }).state).toBe('wet');
  });

  it('says when a crop cannot do without, and only on a bed that asks for water', () => {
    const stageOf = (cropId: string, age: number, dryDays = 16) => {
      const actual = { plantOut: ago(age) };
      const { reasons } = run({
        plantings: [makePlanting({ cropId, methodId: 'plants', actual })],
        cropOf: builtInCatalogue.crop,
        weather: dryFor(dryDays),
      });
      return reasons.flatMap((r) => (r.kind === 'critical-stage' ? r.stage : [])).join();
    };
    for (const { id } of builtInCrops) expect(stageOf(id, 5), id).toBe('newly planted');
    expect([20, 60].map((age) => stageOf('beetroot', age))).toEqual(['', '']);
    expect([20, 60].map((age) => stageOf('calabrese', age))).toEqual(['', 'making heads']);
    expect([20, 60].map((age) => stageOf('courgette', age))).toEqual([
      'thirsty all summer',
      'thirsty all summer',
    ]);
    expect(stageOf('courgette', 60, 1)).toBe('');
  });

  it('perennials rest in winter', () => {
    const rhubarb = makePlanting({ cropId: 'rhubarb', methodId: 'crowns' });
    const use = (today: string) =>
      run({
        plantings: [rhubarb],
        today,
        weather: steady({ from: addDays(today, -10), to: addDays(today, 14), today, et0Mm: 1 }),
      }).series[8]?.usedMm ?? 0;
    expect(use('2026-01-15')).toBeCloseTo(0.4, 1);
    expect(use('2026-06-15')).toBeCloseTo(0.95, 1);
  });

  it('a perennial with a planting date grows up and then keeps to the seasons', () => {
    const kcIn = (planted: string, today = '2026-07-15') => {
      const rhubarb = makePlanting({
        cropId: 'rhubarb',
        methodId: 'crowns',
        actual: { plantOut: planted },
      });
      const weather = steady({
        from: addDays(today, -4),
        to: today,
        et0Mm: 1,
        rain: { [today]: 90 },
      });
      return run({ plantings: [rhubarb], today, weather }).series[4]?.usedMm;
    };
    expect(kcIn('2022-11-01')).toBeCloseTo(0.95, 5); // summers later, in full leaf
    expect(kcIn('2025-11-01')).toBeCloseTo(0.95, 5);
    expect(kcIn('2026-07-01')).toBeCloseTo(0.4, 5); // two weeks in, still small
    expect(kcIn('2022-11-01', '2026-12-20')).toBeCloseTo(0.4, 5);
  });
});

describe('a soil check', () => {
  it('beats the model and the model carries on from it', () => {
    const weather = dryFor(20);
    expect(run({ weather }).state).toBe('today');
    expect(run({ weather, soilChecks: [felt(TODAY, 'wet')] }).state).toBe('wet');
    expect(run({ weather, soilChecks: [felt(TODAY, 'moist')] }).dryness).toBeCloseTo(0.5, 5);
    expect(run({ weather: dryFor(0), soilChecks: [felt(TODAY, 'dry')] }).state).toBe('today');
    // Feeling dry soil never makes a parched bed wetter.
    expect(run({ weather, soilChecks: [felt(TODAY, 'dry')] }).dryness).toBe(
      run({ weather }).dryness,
    );
    const twoDaysOn = run({ weather, soilChecks: [felt(ago(2), 'wet')] });
    expect(twoDaysOn.depletionMm).toBeCloseTo(2 * 4 * 1.15, 1);
    expect(twoDaysOn.confidence).toBe('high');
    expect(twoDaysOn.reasons[0]).toEqual({ kind: 'soil-check', state: 'wet', date: ago(2) });
  });

  it('never makes a dry seedbed wetter by calling it dry', () => {
    const sown = makePlanting({
      cropId: 'lettuce',
      methodId: 'direct-sow',
      actual: { sowDirect: ago(6) },
    });
    const without = run({ plantings: [sown], weather: dryFor(6) });
    const felt6 = run({
      plantings: [sown],
      weather: dryFor(6),
      soilChecks: [felt(TODAY, 'dry')],
    });
    expect(without.dryness).toBeGreaterThan(1.5);
    expect(felt6.dryness).toBeGreaterThanOrEqual(without.dryness);
  });

  it('counts in order with watering on the same day', () => {
    const check = felt(TODAY, 'dry');
    const drink = pouring(TODAY, 200);
    expect(run({ soilChecks: [check], waterings: [drink] }).state).toBe('wet');
    const later = { ...check, ...meta(), bedId: 'bed' };
    expect(run({ soilChecks: [later], waterings: [drink] }).state).toBe('today');
  });

  describe('on a day with rain', () => {
    const DAY = ago(1);
    const feltAt = (hour: number, state: 'dry' | 'moist' | 'wet' = 'dry', date = DAY) => ({
      ...felt(date, state),
      createdAt: at(date, hour),
    });
    /** Twelve dry days, then 20 mm in the afternoon, as the weather service has it. */
    const stormy = hourly(dryFor(12), DAY, { 14: 20 }, { fetchedAt: at(TODAY, 0) });
    const seen = (check: ReturnType<typeof felt>, weather = stormy) =>
      run({ weather, soilChecks: [check], timeZone: 'UTC', hour: 9 });

    it('counts the rain that came after it, and not the rain before', () => {
      const without = run({ weather: stormy, timeZone: 'UTC', hour: 9 });
      expect(without.state).toBe('fine');
      expect(seen(feltAt(9)).dryness).toBeCloseTo(without.dryness, 1);
      // Still dry at five o'clock: the storm must have missed the plot.
      expect(seen(feltAt(17)).state).toBe('today');
      expect(seen(feltAt(9, 'moist')).dryness).toBeLessThan(0.4);
      expect(seen(feltAt(17, 'moist')).dryness).toBeGreaterThan(0.5);
    });

    it('has that rain in it when the gauge is read the next morning', () => {
      const reading = (date: ISODate, mm: number) => ({
        ...meta(),
        plotId: 'plot',
        date,
        mm,
        createdAt: at(date, 8),
      });
      const input = {
        weather: stormy,
        soilChecks: [feltAt(17, 'moist')],
        timeZone: 'UTC',
        hour: 9,
      };
      const read = run({ ...input, rainReadings: [reading(DAY, 0), reading(TODAY, 20)] });
      expect(read.dryness).toBeCloseTo(run(input).dryness, 5);
      expect(read.series.map((d) => d.rainMm)).toEqual(run(input).series.map((d) => d.rainMm));
    });

    it('without the hours, takes it that wet soil would not have felt dry', () => {
      const daily = steady({ ...MONTH, rain: { [ago(13)]: 80, [ago(12)]: 80, [DAY]: 20 } });
      expect(seen(feltAt(17), daily).state).toBe('fine');
      expect(seen(feltAt(9), daily).state).toBe('fine');
      expect(seen(feltAt(9, 'moist'), daily).dryness).toBeGreaterThan(0.5);
    });

    it('is right about today, whatever the weather service says', () => {
      const wetToday = steady({ ...MONTH, rain: { [TODAY]: 30 } });
      expect(seen(feltAt(8, 'dry', TODAY), wetToday).state).toBe('today');
    });
  });
});

describe('gaps in the weather', () => {
  it('has nothing to say without recent weather', () => {
    const old = steady({ from: ago(60), to: ago(20) });
    expect(
      computeBedWater({ bed: makeBed(), plantings: [], cropOf, weather: old, today: TODAY }),
    ).toBeNull();
  });

  it('carries on for a few days when the phone has been offline, and trusts it less', () => {
    const weather = steady({ from: ago(40), to: ago(4), rain: { [ago(6)]: 80 } });
    const water = run({ weather });
    expect(water.missingDays).toBe(4);
    expect(water.depletionMm).toBeGreaterThan(15);
    expect(water.confidence).toBe('medium');
  });

  it('starts again after a long gap and says so', () => {
    const weather = [
      ...steady({ from: ago(80), to: ago(50), rain: { [ago(50)]: 90 } }),
      ...steady({ from: ago(5), to: addDays(TODAY, 14), today: TODAY }),
    ];
    const water = run({ weather });
    expect(water.series[0]?.date).toBe(ago(5));
    expect(water.reasons).toContainEqual({ kind: 'model-reset' });
    expect(water.confidence).toBe('low');
    const checked = run({ weather, soilChecks: [felt(ago(1), 'moist')] });
    expect(checked.reasons).not.toContainEqual({ kind: 'model-reset' });
  });

  it('starts full in winter and a little dry otherwise', () => {
    const start = (today: string) =>
      run({ plantings: [], today, weather: steady({ from: today, to: today, et0Mm: 0 }) }).dryness;
    expect(start('2026-01-10')).toBe(0);
    expect(start('2026-06-10')).toBeCloseTo(0.6, 5);
  });
});

describe('advice', () => {
  const tomorrow = addDays(TODAY, 1);
  const advise = (mm: number, prob: number, over: Partial<BedWaterInput> = {}) => {
    const weather = steady({
      ...MONTH,
      rain: { [ago(5)]: 80, [tomorrow]: mm },
      prob: { [tomorrow]: prob },
    });
    return wateringAdvice(run({ weather, ...over }));
  };

  it('holds off when enough rain is likely', () => {
    expect(advise(20, 80)).toMatchObject({
      action: 'hold-off',
      rain: { mm: 20, from: tomorrow, to: tomorrow, probPct: 80 },
    });
  });

  it("only counts on a second day's rain as far as it is likely", () => {
    const after = addDays(TODAY, 2);
    const twoDays = (first: [number, number], second: [number, number]) => {
      const weather = steady({
        ...MONTH,
        rain: { [ago(5)]: 80, [tomorrow]: first[0], [after]: second[0] },
        prob: { [tomorrow]: first[1], [after]: second[1] },
      });
      return wateringAdvice(run({ weather }));
    };
    expect(twoDays([6, 90], [12, 45])).toMatchObject({
      action: 'maybe-rain',
      rain: { mm: 18, from: tomorrow, to: after, probPct: 45 },
    });
    expect(twoDays([6, 90], [12, 75])).toMatchObject({
      action: 'hold-off',
      rain: { mm: 18, probPct: 75 },
    });
  });

  it('is less sure when the rain is, and ignores a shower', () => {
    expect(advise(20, 50).action).toBe('maybe-rain');
    expect(advise(20, 20).action).toBe('water');
    expect(advise(4, 95).action).toBe('water');
  });

  it('waits less long the drier it is', () => {
    const waitFor = (daysAhead: number, dryDays: number, probPct = 90) => {
      const date = addDays(TODAY, daysAhead);
      const weather = hourly(dryFor(dryDays), date, { 18: 25 }, { probPct, fetchedAt: 0 });
      return wateringAdvice(run({ weather, timeZone: 'UTC', hour: 9 }));
    };
    // Nearly short of water: rain the day after tomorrow will do.
    expect(waitFor(2, 4)).toMatchObject({
      action: 'hold-off',
      rain: { from: addDays(TODAY, 2), to: addDays(TODAY, 2) },
    });
    // Short already: it has to be tomorrow. Short for days: it has to be today.
    expect(waitFor(2, 7)).toMatchObject({ action: 'water', cannotWait: 'dry' });
    expect(waitFor(1, 6).action).toBe('hold-off');
    expect(waitFor(1, 14)).toMatchObject({ action: 'water', cannotWait: 'dry' });
    expect(waitFor(0, 14)).toMatchObject({ action: 'hold-off', rain: { from: TODAY, to: TODAY } });
    // Rain that is only possible is no comfort to a bed like that.
    expect(waitFor(0, 6, 50).action).toBe('maybe-rain');
    expect(waitFor(0, 14, 50)).toMatchObject({ action: 'water' });
    expect(waitFor(0, 14, 50).cannotWait).toBeUndefined();
  });

  it('does not make seedlings or covered beds wait', () => {
    const seedlings = makePlanting({
      cropId: 'lettuce',
      methodId: 'plants',
      actual: { plantOut: ago(3) },
    });
    expect(advise(20, 90, { plantings: [seedlings] })).toMatchObject({
      action: 'water',
      cannotWait: 'young',
    });
    expect(advise(20, 90, { bed: makeBed({ cover: 'cloche' }) })).toMatchObject({
      action: 'water',
      cannotWait: 'covered',
    });
  });

  it('has nothing to do when the bed is fine', () => {
    const wet = [pouring(TODAY, 200)];
    expect(advise(0, 0, { waterings: wet }).action).toBe('none');
  });
});

describe('rain still to come today', () => {
  const seen = (crop: Partial<Planting>, mm: number, probPct: number, days = 21) =>
    run({
      plantings: [makePlanting({ actual: { plantOut: ago(70) }, ...crop })],
      weather: hourly(dryFor(days), TODAY, { 16: mm }, { probPct, fetchedAt: at(TODAY, 8) }),
      timeZone: 'UTC',
      hour: 9,
    });

  it('is not in the soil yet, however likely it is', () => {
    for (const cropId of ['strawberry', 'potato', 'lettuce']) {
      const dry = seen({ cropId }, 0, 0);
      expect(dry.state).toBe('today');
      for (const probPct of [35, 60, 90]) {
        const { state, dryness, needLitres } = seen({ cropId }, 15, probPct);
        expect({ state, dryness, needLitres }).toEqual({
          state: 'today',
          dryness: dry.dryness,
          needLitres: dry.needLitres,
        });
      }
    }
  });

  it('is in it by tomorrow when it is likely', () => {
    const next = (probPct: number) =>
      seen({}, 20, probPct).series.find((d) => d.date === addDays(TODAY, 1));
    expect(next(90)?.dryness).toBeLessThan(0.6);
    expect(next(35)?.dryness).toBeGreaterThan(1);
  });

  it('counts for the eve of a wet day, so rain through midnight is waited for', () => {
    // 16 mm in all, starting this evening.
    const splitAt = (today: number) => {
      const weather = hourly(dryFor(11), TODAY, { 20: today }, { fetchedAt: at(TODAY, 8) });
      const rest = hourly(weather, addDays(TODAY, 1), { 2: 16 - today }, { fetchedAt: 0 });
      return run({ weather: rest, timeZone: 'UTC', hour: 9 });
    };
    for (const water of [splitAt(16), splitAt(8)]) {
      expect(water.dryness).toBeGreaterThan(1.2);
      expect(wateringAdvice(water)).toMatchObject({ action: 'hold-off', rain: { mm: 16 } });
    }
    const today = splitAt(8).series.find((d) => d.when === 'today');
    expect(today?.drynessIfRain).toBeLessThan(0.9);
    // A few drops tonight are no help until tomorrow.
    expect(wateringAdvice(splitAt(1))).toMatchObject({ action: 'water', cannotWait: 'dry' });
  });

  it('is told apart from what has fallen', () => {
    const today = (mm: number, probPct: number) =>
      seen({}, mm, probPct).series.find((d) => d.when === 'today');
    expect(today(20, 90)).toMatchObject({
      rainMm: 0,
      rainLaterMm: 20,
      forecast: { rainMm: 20, probPct: 90 },
    });
    // Only what is likely is counted on.
    expect(today(20, 60)).toMatchObject({ rainMm: 0, forecast: { rainMm: 20, probPct: 60 } });
    expect(today(20, 60)).not.toHaveProperty('rainLaterMm');
    expect(today(0, 90)).not.toHaveProperty('rainLaterMm');
  });

  it('is not shown for a bed that is under cover', () => {
    const hours = { 7: 3, 16: 14 };
    const weather = hourly(dryFor(3), TODAY, hours, { probPct: 90, fetchedAt: at(TODAY, 8) });
    const over = { weather, timeZone: 'UTC', hour: 9 };
    const on = (water: BedWater, date: ISODate) => water.series.find((d) => d.date === date);
    const open = run(over);
    expect(on(open, ago(3))?.rainMm).toBe(80);
    expect(on(open, TODAY)?.rainMm).toBe(3);
    // The cloche went on yesterday, so the rain before that did get in.
    const cloche = amend(ago(1), 'covered', { cover: 'cloche' });
    const covered = run({ ...over, bed: makeBed({ cover: 'cloche' }), amendments: [cloche] });
    expect(on(covered, ago(3))).toMatchObject({ rainMm: 80 });
    expect(on(covered, ago(3))).not.toHaveProperty('isCovered');
    const today = on(covered, TODAY);
    expect(today).toMatchObject({ rainMm: 0, isCovered: true });
    for (const key of ['forecast', 'rainLaterMm', 'drynessIfRain']) {
      expect(on(open, TODAY)).toHaveProperty(key);
      expect(today).not.toHaveProperty(key);
    }
  });
});

describe('stateOn', () => {
  const lastDaysOf = (water: BedWater) => [4, 3, 2, 1].map((d) => stateOn(water, ago(d)));

  it('looks back, and ahead for as long as there is a forecast', () => {
    const water = run({ weather: dryFor(6) });
    const on = (days: number) => stateOn(water, addDays(TODAY, days));
    expect([-6, -4, 0, 3].map(on)).toEqual(['wet', 'fine', water.state, 'today']);
    expect(on(-400)).toBeNull();
    expect(on(40)).toBeNull();
    const empty = run({ plantings: [], weather: dryFor(35) });
    expect(stateOn(empty, addDays(TODAY, 10))).toBe('fine');
  });

  it('goes by what grew there on that day', () => {
    const actual = { plantOut: ago(60), clear: ago(3) };
    const cleared = run({ plantings: [makePlanting({ actual })], weather: dryFor(18) });
    expect(cleared).toMatchObject({ state: 'fine', planted: false });
    expect(stateOn(cleared, ago(4))).toBe('today');
    expect(stateOn(cleared, ago(3))).toBe('fine');
  });

  it('does not forget that a bed needed water soon once it has been watered', () => {
    // One of them asks for water today for the first time.
    const spells = [5, 6, 7, 8, 9, 10, 11, 12].map((days) => run({ weather: dryFor(days) }));
    const first = spells.find((w) => w.state === 'today' && stateOn(w, ago(1)) === 'soon');
    if (!first) throw new Error('no such spell');
    const weather = dryFor(5 + spells.indexOf(first));
    // In one go, or can by can: it is the bed before the first can that counts.
    for (const cans of [1, 2, 5]) {
      const can = () => pouring(TODAY, first.needLitres / cans);
      const watered = run({ weather, waterings: Array.from({ length: cans }, can) });
      expect(['wet', 'fine']).toContain(watered.state);
      expect(lastDaysOf(watered)).toEqual(lastDaysOf(first));
    }
  });

  it('nor that new plants did, whose soil is only dry at the top', () => {
    const actual = { plantOut: ago(10) };
    const plantings = [makePlanting({ cropId: 'lettuce', methodId: 'plants', actual })];
    // Cool and dry since a downpour on the day they went in.
    const weather = steady({ ...MONTH, et0Mm: 0.8, rain: { [ago(10)]: 60 } });
    const dry = run({ plantings, weather });
    const watered = run({ plantings, weather, waterings: [pouring(TODAY, dry.needLitres)] });
    expect(lastDaysOf(dry).slice(-2)).toEqual(['soon', 'soon']);
    expect(lastDaysOf(watered)).toEqual(lastDaysOf(dry));
  });

  it('nor makes a bed that was watered early look as if it had been due', () => {
    const early = (planting: Planting, since: number) => {
      const over = {
        plantings: [planting],
        weather: steady({ ...MONTH, et0Mm: 0.8, rain: { [ago(since)]: 80 } }),
      };
      // Most of the easy water has gone, but in cool weather the rest lasts for about a week.
      const dry = run(over);
      expect(dry.dryness).toBeGreaterThan(0.7);
      expect(dry.daysUntilWater).toBeGreaterThan(5);
      return lastDaysOf(run({ ...over, waterings: [pouring(TODAY, dry.soakLitres)] }));
    };
    const allFine = ['fine', 'fine', 'fine', 'fine'];
    expect(early(potatoes, 26)).toEqual(allFine);
    // The ground between half-grown carrots is dry on top, which no longer matters to them.
    const actual = { sowDirect: ago(40) };
    const carrots = makePlanting({ cropId: 'carrot', methodId: 'direct-sow', actual });
    expect(early(carrots, 20)).toEqual(allFine);
  });
});

describe('the ground to water', () => {
  const planted = (days: number, over: Partial<Planting> = {}) =>
    makePlanting({
      cropId: 'courgette',
      methodId: 'plants',
      layout: 'block',
      actual: { plantOut: ago(days) },
      ...over,
    });
  const groundOf = (...plantings: Planting[]) =>
    run({ plantings, cropOf: builtInCatalogue.crop }).plantings.map(
      ({ plantingId, areaM2 }) => [plantingId, areaM2] as const,
    );
  const areaFor = (planting: Planting) => groundOf(planting)[0]?.[1] ?? 0;

  it('grows with the plants, from a ring round each to all that they stand on', () => {
    const [small, half, grown] = [0, 25, 60].map((days) => areaFor(planted(days)));
    expect(small).toBeCloseTo(0.35 * 3.6, 5);
    expect(half).toBeCloseTo((0.35 + 0.65 / 2) * 3.6, 5);
    expect(grown).toBeCloseTo(3.6, 5);
  });

  it('is all of it from the start where they stand close', () => {
    const wettedFor = (over: Partial<Planting>) =>
      run({ plantings: [planted(0, over)], cropOf: builtInCatalogue.crop }).plantings[0]?.wetted;
    const rowsOf = (cropId: string) => wettedFor({ cropId, layout: 'rows' });
    // A strip along each row: 20 cm of the 15, 30 and 75 cm between them.
    expect(rowsOf('radish')).toBe(1);
    expect(rowsOf('leek')).toBeCloseTo(20 / 30, 5);
    expect(rowsOf('potato-maincrop')).toBeCloseTo(0.35, 5);
    // By the user's own spacing, and all over where seed was scattered.
    const wide = { inRowCm: 15, betweenRowCm: 40 };
    expect(wettedFor({ cropId: 'radish', layout: 'rows', spacing: wide })).toBeCloseTo(0.5, 5);
    expect(wettedFor({ layout: 'broadcast' })).toBe(1);
    expect(wettedFor({ cropId: 'gone' })).toBe(1);
  });

  it('is no more than so many plants take up', () => {
    // 90 cm each way, in a bed of 3.6 m².
    expect(areaFor(planted(60, { plantCount: 2 }))).toBeCloseTo(2 * 0.81, 5);
    expect(areaFor(planted(60, { plantCount: 12 }))).toBeCloseTo(3.6, 5);
    // A count of one in a big bed may be a slip, so it never comes to next to nothing.
    expect(areaFor(planted(60, { plantCount: 1 }))).toBeCloseTo(0.3 * 3.6, 5);
  });

  it('counts plants that share a hole by the hole', () => {
    const inHoles = (perStation: number): Crop => {
      const crop = builtInCatalogue.crop('courgette') as Crop;
      return { ...crop, spacing: { ...crop.spacing, perStation } };
    };
    const areaWith = (perStation: number) =>
      run({ plantings: [planted(60, { plantCount: 4 })], cropOf: () => inHoles(perStation) })
        .plantings[0]?.areaM2;
    expect(areaWith(1)).toBeCloseTo(4 * 0.81, 5);
    expect(areaWith(2)).toBeCloseTo(2 * 0.81, 5);
  });

  it('is shared only where there is too little for all', () => {
    const [one, two, many] = [
      planted(60, { plantCount: 1 }),
      planted(60, { plantCount: 2 }),
      planted(60),
    ];
    const total = (...plantings: Planting[]) =>
      groundOf(...plantings).reduce((sum, [, areaM2]) => sum + areaM2, 0);
    expect(total(one, two)).toBeCloseTo((0.3 + 0.45) * 3.6, 5);
    expect(total(one, two, many)).toBeCloseTo(3.6, 5);
    // Those that were counted take their own part, and the rest of the bed is for the others.
    expect(new Map(groundOf(one, many)).get(one.id)).toBeCloseTo((0.3 / 1.3) * 3.6, 5);
  });
});

describe('when water is short', () => {
  /** Settled in, and in the ground since spring, as crops of the library. */
  const grown = (cropId: string, over: Partial<Planting> = {}) =>
    makePlanting({
      cropId,
      methodId: 'plants',
      actual: { plantOut: ago(cropId === 'rhubarb' ? 800 : 60) },
      ...over,
    });
  const library = (over: Partial<BedWaterInput>) => run({ cropOf: builtInCatalogue.crop, ...over });

  it('a crop that can do without is not asked about until it has for a good while', () => {
    /** Days after a drenching until it is time to water. */
    const lasts = (cropId: string) => {
      const day = Array.from({ length: 40 }, (_, i) => i).find(
        (days) => library({ plantings: [grown(cropId)], weather: dryFor(days) }).state === 'today',
      );
      return day ?? Number.POSITIVE_INFINITY;
    };
    // Roots of the same depth, in hot weather: 4 mm a day.
    expect(lasts('lettuce-hearting')).toBeLessThanOrEqual(5);
    for (const cropId of ['onion', 'leek']) expect(lasts(cropId)).toBeGreaterThanOrEqual(11);
    // Squash as well, until it flowers. Then it asks as often as anything else with such roots.
    expect(lasts('winter-squash')).toBeLessThanOrEqual(14);
    expect(lasts('beetroot')).toBeLessThanOrEqual(12);
    expect(lasts('rhubarb')).toBeGreaterThanOrEqual(21);
    expect(lasts('rhubarb')).toBeLessThanOrEqual(35);
  });

  describe('it has to settle in first', () => {
    const now = (over: Partial<Planting>, records: Partial<BedWaterInput> = {}) =>
      library({ plantings: [makePlanting(over)], ...records }).plantings[0];
    const ranks = (cropId: string, ...ages: number[]) =>
      ages.map(
        (age) => now({ cropId, methodId: 'plants', actual: { plantOut: ago(age) } })?.priority.rank,
      );
    const year = 365;

    it('for a month or so, or for years where it stays that long', () => {
      expect(ranks('leek', 13, 29, 30)).toEqual(['first', 'next', 'last']);
      expect(ranks('rhubarb', year - 1, year)).toEqual(['next', 'last']);
      expect(ranks('asparagus', 2 * year - 1, 2 * year)).toEqual(['next', 'last']);
      expect(ranks('apple', 3 * year - 1, 3 * year)).toEqual(['next', 'last']);
    });

    it('and a sowing not before it is up', () => {
      const sown = (cropId: string, days: number) =>
        ({ cropId, methodId: 'direct-sow', actual: { sowDirect: ago(days) } }) as const;
      // Up after 14 to 24 days, and settled in 20 days later.
      const onions = [20, 23, 24, 43, 44].map((days) => now(sown('onion', days)));
      expect(onions.map((water) => water?.young)).toEqual(['sown', 'sown', null, null, null]);
      expect(onions.map((water) => water?.priority.rank).slice(2)).toEqual([
        'next',
        'next',
        'last',
      ]);
      // Radishes are up within days, and stay small for the usual fortnight.
      expect([13, 14].map((days) => now(sown('radish', days))?.young)).toEqual(['sown', null]);
      // Unless somebody looks: they came up sooner, or a day ago they were not there yet.
      const youngWhen = (days: number, seenDaysAgo: number, notYet?: true) => {
        const planting = makePlanting(sown('onion', days));
        const seen: Observation = {
          ...meta(),
          plantingId: planting.id,
          date: ago(seenDaysAgo),
          milestone: 'germinated',
          ...(notYet && { notYet }),
        };
        return library({ plantings: [planting], observations: [seen] }).plantings[0]?.young;
      };
      expect(youngWhen(20, 5)).toBeNull();
      expect([youngWhen(26, 1, true), youngWhen(35, 8, true)]).toEqual(['sown', null]);
    });
  });

  it('it learns to do without over the month after that', () => {
    const lasts = (cropId: string, age: number) => {
      const leeks = makePlanting({ cropId, methodId: 'plants', actual: { plantOut: ago(age) } });
      // The other is a crop of the user's own that is like leeks but for this.
      const like = (id: string) => ({ ...(builtInCatalogue.crop('leek') as Crop), id });
      const isDry = (days: number) =>
        run({ plantings: [leeks], cropOf: like, weather: dryFor(days) }).state === 'today';
      return Array.from({ length: 40 }, (_, i) => i).findIndex(isDry);
    };
    // Days longer than the other. Deeper roots make the difference larger still.
    const longer = [30, 44, 58, 100].map((age) => lasts('leek', age) - lasts('my-leeks', age));
    expect(longer).toEqual([0, 3, 7, 9]);
  });

  it('nothing that is due turns Fine without a drop', () => {
    const rainDay = ago(80);
    let wereDue = 0;
    for (const et0Mm of [1, 4]) {
      // In cool weather soil dries more slowly than a crop learns to do without.
      const weather = steady({ ...MONTH, from: ago(110), et0Mm, rain: { [rainDay]: 200 } });
      for (const { id: cropId } of builtInCrops) {
        for (const age of [82, 95]) {
          const { series, plantings } = library({
            plantings: [grown(cropId, { actual: { plantOut: ago(age) } })],
            weather,
          });
          if (plantings[0]?.leaveDry !== null) continue; // it is ripening
          // For its first fortnight it goes by the top few centimetres, and then it has roots.
          const rooted = ago(age - 14);
          const states = series
            .filter(({ date }) => date > rainDay && date >= rooted && date <= TODAY)
            .map(({ state }) => state);
          const due = states.indexOf('today');
          if (due < 0) continue;
          wereDue++;
          const about = `${cropId} after ${age} days with ${et0Mm} mm a day`;
          expect(new Set(states.slice(due)), about).toEqual(new Set(['today']));
        }
      }
    }
    expect(wereDue).toBeGreaterThan(200);
  });

  it('soil that feels dry does not change what such a crop can do without', () => {
    const feltDry = (cropId: string) =>
      library({
        plantings: [grown(cropId)],
        weather: dryFor(1),
        soilChecks: [felt(TODAY, 'dry')],
      });
    expect(feltDry('beetroot').state).toBe('today');
    const rhubarb = feltDry('rhubarb');
    expect(rhubarb.state).toBe('fine');
    expect(patientWords(rhubarb, (id) => id)).toBe('Rhubarb can do without for a good while.');
  });

  it('it says how long such a crop can still last, and is right about it', () => {
    const inDays = (days: number) =>
      library({ plantings: [grown('leek')], weather: dryFor(days) }).daysUntilWater;
    const [before = 0, later = 0] = [inDays(6) ?? 0, inDays(9) ?? 0];
    expect(before).toBeGreaterThan(5);
    expect(Math.abs(before - later - 3)).toBeLessThanOrEqual(1);
  });

  it('what is poured goes first to what cannot do without', () => {
    const side = (x: number) => ({ region: { type: 'rect', x, y: 0, w: 100, h: 120 } as const });
    const lettuces = grown('lettuce-hearting', side(0));
    const beetroot = grown('beetroot', side(100));
    const leeks = grown('leek', side(200));
    const plantings = [leeks, beetroot, lettuces];
    const water = (litres: number) => {
      const { plantings: after } = library({
        plantings,
        weather: dryFor(25),
        waterings: litres > 0 ? [pouring(TODAY, litres)] : [],
      });
      return new Map(after.map((p) => [p.plantingId, p]));
    };
    const dry = water(0);
    const turns = [lettuces, beetroot, leeks].map(({ id }) => dry.get(id)?.turn);
    expect(turns).toEqual([0, 1, 2]);
    const need = (planting: Planting) => dry.get(planting.id)?.needLitres ?? 0;

    const isDue = (after: ReturnType<typeof water>, { id }: Planting) =>
      after.get(id)?.state === 'today';
    const forOne = water(need(lettuces));
    expect([lettuces, beetroot, leeks].map((p) => isDue(forOne, p))).toEqual([false, true, true]);
    const forTwo = water(need(lettuces) + need(beetroot));
    expect([lettuces, beetroot, leeks].map((p) => isDue(forTwo, p))).toEqual([false, false, true]);
    // Not a drop has gone astray.
    const dryness = (after: ReturnType<typeof water>, { id }: Planting) =>
      after.get(id)?.dryness ?? 0;
    expect(dryness(forOne, beetroot)).toBeCloseTo(dryness(dry, beetroot), 5);
    expect(dryness(forTwo, leeks)).toBeCloseTo(dryness(dry, leeks), 5);
  });
});

describe('a second round on the same day', () => {
  /** Two thirds of the bed is lettuces, which cannot wait, and the rest is kale, which can. */
  const planted = { methodId: 'plants', actual: { plantOut: ago(35) } } as const;
  const lettuces = makePlanting({
    ...planted,
    cropId: 'lettuce-loose-leaf',
    region: { type: 'rect', x: 0, y: 0, w: 200, h: 120 },
  });
  const kale = makePlanting({
    ...planted,
    cropId: 'kale',
    region: { type: 'rect', x: 200, y: 0, w: 100, h: 120 },
  });
  const bedAfter = (waterings: WateringEvent[], soilChecks: SoilCheck[] = []) => {
    const water = run({
      plantings: [lettuces, kale],
      cropOf: builtInCatalogue.crop,
      weather: dryFor(15),
      waterings,
      soilChecks,
    });
    const of = ({ id }: Planting) => water.plantings.find((p) => p.plantingId === id);
    return { ...water, lettuces: of(lettuces), kale: of(kale) };
  };
  const dry = bedAfter([]);
  const soak = dry.lettuces?.needLitres ?? 0;

  it('goes on where the first one stopped, and names both that it is for', () => {
    expect([dry.lettuces?.turn, dry.kale?.turn]).toEqual([0, 1]);
    const begun = bedAfter([pouring(TODAY, 20)]);
    // The lettuces can wait for the rest of their soak now, and get it along with the kale.
    expect(begun.lettuces).toMatchObject({ turn: 1, served: 'part' });
    expect(begun.lettuces?.needLitres).toBeCloseTo(soak - 20, 5);
    expect(begun.kale).toMatchObject({ turn: 1, needLitres: dry.kale?.needLitres });
    const done = bedAfter([pouring(TODAY, 20), pouring(TODAY, begun.needLitres)]);
    expect(done).toMatchObject({ needLitres: 0, state: 'wet' });
  });

  it('is only for the others once those that could not wait have had their soak', () => {
    const served = bedAfter([pouring(TODAY, soak)]);
    expect(served.lettuces).toMatchObject({ served: 'all', needLitres: 0 });
    expect(served.kale).toMatchObject({ served: null, turn: 1 });
    expect(served.needLitres).toBeCloseTo(dry.kale?.needLitres ?? 0, 5);
    // The last drops of a soak go without a word, on the bill of the kale.
    const nearly = bedAfter([pouring(TODAY, 0.95 * soak)]);
    expect(nearly.lettuces).toMatchObject({ served: 'all', needLitres: 0 });
    expect(nearly.kale?.needLitres).toBeCloseTo(served.needLitres + 0.05 * soak, 5);
    const done = bedAfter([pouring(TODAY, 0.95 * soak), pouring(TODAY, nearly.needLitres)]);
    expect(done).toMatchObject({ needLitres: 0, state: 'wet' });
  });

  it('names what gets the next can, when that is what had most of a soak', () => {
    const begun = bedAfter([pouring(TODAY, 0.8 * soak)]);
    expect(begun.lettuces).toMatchObject({ served: 'all', turn: 1 });
    expect(begun.lettuces?.needLitres).toBeCloseTo(0.2 * soak, 5);
    expect(begun.kale?.needLitres).toBeCloseTo(dry.kale?.needLitres ?? 0, 5);
    // One more can goes to the lettuces, and does nothing for the kale.
    const more = bedAfter([pouring(TODAY, 0.8 * soak), pouring(TODAY, 0.2 * soak)]);
    expect(more.kale?.dryness).toBeCloseTo(begun.kale?.dryness ?? 0, 5);
    expect(more.lettuces?.dryness).toBe(0);
  });

  it('is not for a bed that had most of its soak, where nothing else asks', () => {
    // Its roots go so deep that it will want water again soon, however much it was given today.
    const sweetcorn = makePlanting({ ...planted, cropId: 'sweetcorn' });
    const cornAfter = (litres: number) =>
      run({
        plantings: [{ ...sweetcorn, actual: { plantOut: ago(60) } }],
        cropOf: builtInCatalogue.crop,
        weather: dryFor(60),
        waterings: litres > 0 ? [pouring(TODAY, litres)] : [],
      });
    const all = cornAfter(0).needLitres;
    const half = cornAfter(0.5 * all);
    expect(half.state).toBe('soon');
    expect(half.needLitres).toBeCloseTo(0.5 * all, 5);
    expect(wateringAdvice(half).action).toBe('water');
    const most = cornAfter(0.76 * all);
    expect(most).toMatchObject({ state: 'soon', needLitres: 0 });
    expect(wateringAdvice(most).action).toBe('none');
  });

  it('comes to what one round would have been, however it is split', () => {
    const inOne = bedAfter([pouring(TODAY, dry.needLitres)]);
    for (const first of [5, 20, 0.5 * soak, 0.9 * soak, soak]) {
      const events = [pouring(TODAY, first)];
      const { needLitres } = bedAfter(events);
      expect(first + needLitres, `${first} litres first`).toBeCloseTo(dry.needLitres, 5);
      const inTwo = bedAfter([...events, pouring(TODAY, needLitres)]);
      for (const [i, planting] of inTwo.plantings.entries()) {
        expect(planting.dryness).toBeCloseTo(inOne.plantings[i]?.dryness ?? 9, 5);
      }
    }
  });

  it('starts anew when the soil was felt in between', () => {
    const check = { ...felt(TODAY, 'dry'), createdAt: Number.MAX_SAFE_INTEGER };
    const again = bedAfter([pouring(TODAY, soak)], [check]);
    expect(again.lettuces).toMatchObject({ turn: 0, served: null });
    expect(again.lettuces?.needLitres).toBeGreaterThan(20);
  });
});

describe('isThirsty', () => {
  it('is half-way there, down to the last day’s drink, or new, but never best left dry', () => {
    const grown = { young: null, leaveDry: null, priority: { rank: 'next', because: null } };
    const thirsty = (easy: number, over: { drinkMm?: number; demand?: object } = {}) =>
      isThirsty({ easy, rest: 0, top: 0 }, {
        rawMm: 10,
        drinkMm: 3,
        spare: 0,
        ...over,
        demand: { ...grown, ...over.demand },
      } as ColumnDay);
    expect([0.4, 0.5].map((easy) => thirsty(easy))).toEqual([false, true]);
    expect(thirsty(0.4, { drinkMm: 6 })).toBe(true);
    expect(thirsty(0.1, { demand: { young: 'planted' } })).toBe(true);
    expect(thirsty(0.9, { demand: { leaveDry: 'ripening' } })).toBe(false);
    // What can do without is not watered along with the others while it still has some.
    expect(thirsty(0.9, { demand: { priority: { rank: 'last', because: null } } })).toBe(false);
  });
});

describe('any bed at all', () => {
  /** Numbers that look random and are the same every time. */
  const dice = (seed: number) => {
    let n = seed;
    return () => {
      n = (n * 16807) % 2147483647;
      return n / 2147483647;
    };
  };
  const crops = ['parsnip', 'leek', 'lettuce', 'potato', 'tomato', 'strawberry', 'unknown'];
  const beds = Array.from({ length: 150 }, (_, i) => {
    const roll = dice(i * 7919 + 1);
    const pick = <T>(from: readonly T[]) => from[Math.floor(roll() * from.length)] as T;
    const [w, h] = [Math.round(40 + roll() * 400), Math.round(40 + roll() * 200)];
    const bed = makeBed({
      shape: { type: 'rect', x: 0, y: 0, w, h },
      soil: pick(['sand', 'loam', 'clay'] as const),
      soilDepthCm: pick([null, null, 15, 30]),
      mulch: pick(['none', 'straw'] as const),
      exposure: pick(['sheltered', 'normal', 'exposed'] as const),
    });
    const plantings = Array.from({ length: Math.floor(roll() * 4) }, () => {
      const isSown = roll() < 0.4;
      const day = ago(Math.floor(roll() * 90));
      return makePlanting({
        cropId: pick(crops),
        methodId: isSown ? 'direct-sow' : 'plants',
        actual: isSown ? { sowDirect: day } : { plantOut: day },
        ...(roll() < 0.6
          ? { region: { type: 'rect', x: 0, y: 0, w: Math.ceil(w * roll()), h } as const }
          : {}),
      });
    });
    const rain = Object.fromEntries(
      Array.from({ length: 40 }, (_, d) => [ago(d), roll() < 0.15 ? roll() * 20 : 0]),
    );
    return { bed, plantings, weather: steady({ ...MONTH, et0Mm: 1 + roll() * 5, rain }) };
  });

  it('gives sensible numbers', () => {
    for (const input of beds) {
      const water = run(input);
      for (const d of water.series) {
        expect(d.dryness).toBeGreaterThanOrEqual(0);
        expect(d.dryness).toBeLessThanOrEqual(2.000001);
        expect(Number.isFinite(d.usedMm + d.wateredMm)).toBe(true);
      }
      const perM2 = (water.needLitres || water.soakLitres) / water.wateredAreaM2;
      expect(perM2).toBeGreaterThanOrEqual(0);
      expect(perM2).toBeLessThanOrEqual(25 / 0.9 + 0.001);
      expect(water.state === 'today').toBe(water.planted && water.dryness >= 1);
      expect(stateOn(water, TODAY)).toBe(water.state);
    }
  });

  it('looks back on yesterday as it was seen then', () => {
    const yesterday = ago(1);
    let wereDue = 0;
    for (const input of beds) {
      // The forecast came true.
      const seen = run({ ...input, today: yesterday }).state;
      const water = run(input);
      expect(stateOn(water, yesterday)).toBe(seen);
      const poured = pouring(TODAY, Math.ceil(water.needLitres || water.soakLitres));
      expect(stateOn(run({ ...input, waterings: [poured] }), yesterday)).toBe(seen);
      if (seen === 'soon') wereDue++;
    }
    expect(wereDue).toBeGreaterThan(5);
  });

  it('turns a tap into something to pour, and a light watering never beats a soak', () => {
    const defaults = {
      soil: 'loam',
      wateringMethod: 'can',
      canLitres: 10,
      hoseLitresPerMin: 12,
    } as const;
    for (const input of beds) {
      const water = run(input);
      const soak = resolveWatering({ kind: 'soak' }, water, defaults).litres;
      const light = resolveWatering({ kind: 'light' }, water, defaults).litres;
      expect(light).toBeGreaterThanOrEqual(1);
      expect(light).toBeLessThanOrEqual(soak);
      const soaked = run({ ...input, waterings: [pouring(TODAY, soak)] });
      if (water.needLitres > 0) expect(['wet', 'fine']).toContain(soaked.state);
    }
  });

  it('is out of "Water today" after one good soak', () => {
    let asked = 0;
    for (const input of beds) {
      const before = run(input);
      if (before.state !== 'today') continue;
      asked++;
      const soaked = run({ ...input, waterings: [pouring(TODAY, before.needLitres)] });
      for (const planting of soaked.plantings) expect(planting.dryness).toBeLessThan(1);
    }
    expect(asked).toBeGreaterThan(50);
  });

  it('is never drier for having had more water', () => {
    for (const input of beds) {
      const drynessAfter = (litres: number) =>
        Math.max(
          0,
          ...run({ ...input, waterings: [pouring(ago(1), litres)] }).plantings.map(
            (p) => p.dryness,
          ),
        );
      const steps = [0, 5, 20, 60, 200].map(drynessAfter);
      for (const [i, step] of steps.entries()) {
        if (i > 0) expect(step).toBeLessThanOrEqual((steps[i - 1] ?? 0) + 0.01);
      }
    }
  });
});

describe('which beds ask for water', () => {
  const advised = (over: Partial<BedWaterInput>) => {
    const water = run(over);
    return { ...water, advice: wateringAdvice(water) };
  };
  const thirst = (over: Partial<BedWaterInput>, date = TODAY) => thirstOn(advised(over), date);

  it('are those that somebody has to water', () => {
    const states = [2, 4, 14].map((days) => thirst({ weather: dryFor(days) }));
    expect(states).toEqual([null, 'soon', 'today']);
    expect(thirst({ weather: dryFor(14), plantings: [] })).toBeNull();
  });

  it('are not those that can wait for the rain', () => {
    const weather = hourly(dryFor(14), TODAY, { 18: 25 }, { probPct: 90, fetchedAt: 0 });
    const rainTonight = { weather, timeZone: 'UTC', hour: 9 };
    expect(run(rainTonight).state).toBe('today');
    expect(thirst(rainTonight)).toBeNull();
    expect(canWaitForRain(advised(rainTonight))).toBe(true);
    expect(canWaitForRain(advised({ weather: dryFor(14) }))).toBe(false);
    expect(canWaitForRain(advised({ weather: dryFor(2) }))).toBe(false);
  });

  it('are none on another date, however dry it will be', () => {
    const dry = { weather: dryFor(14) };
    expect(thirst(dry)).toBe('today');
    expect(thirst(dry, addDays(TODAY, 5))).toBeNull();
    expect(thirst(dry, addDays(TODAY, -1))).toBeNull();
  });
});

describe('the whole plot', () => {
  const plot: Plot = {
    ...meta(),
    name: 'Plot',
    widthCm: 1000,
    heightCm: 1000,
    northBearingDeg: 0,
    ground: 'grass',
    defaults: { soil: 'loam', wateringMethod: 'hose', canLitres: 10, hoseLitresPerMin: 12 },
  };

  it('works out every bed and puts the driest first', () => {
    const beds = [makeBed({ id: 'wet' }), makeBed({ id: 'dry' }), makeBed({ id: 'empty' })];
    const all = computePlotWater(timelineOf({ weather: dryFor(10), today: TODAY }), {
      plot,
      beds,
      influences: plotInfluences(beds, { plot, trees: [], areas: [], structures: [] }),
      plantings: ['wet', 'dry'].map((bedId) =>
        makePlanting({ bedId, actual: { plantOut: ago(70) } }),
      ),
      cropOf,
      waterings: [pouring(TODAY, 300, { bedId: 'wet' })],
    });
    expect(byDryness(all.values()).map((w) => w.bedId)).toEqual(['dry', 'wet', 'empty']);
    expect(all.get('dry')?.advice.action).toBe('water');
    expect(all.get('dry')?.needLitres).toBeCloseTo((25 * 3.6) / 0.8, 5); // hoses waste more
  });

  it("puts a soil check before or after the rain by the plot's own clock", () => {
    // It rained at noon by the clock of the plot, and the soil was felt at 23:00 UTC the day before.
    const wetNoon = hourly(dryFor(12), TODAY, { 12: 20 }, { fetchedAt: at(TODAY, 12) });
    const check = { ...felt(TODAY, 'dry'), createdAt: at(ago(1), 23) };
    const stateIn = (timeZone: string) =>
      computePlotWater(timelineOf({ weather: wetNoon, today: TODAY, hour: 23, timeZone }), {
        plot,
        beds: [makeBed()],
        influences: new Map(),
        plantings: [potatoes],
        cropOf,
        soilChecks: [check],
      }).get('bed')?.state;
    expect(stateIn('Etc/GMT-2')).toBe('wet'); // felt at 01:00, before the rain
    expect(stateIn('Etc/GMT-14')).toBe('today'); // felt at 13:00, after it
  });
});
