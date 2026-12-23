import { describe, expect, it } from 'vitest';
import { addDays } from '../dates';
import { influencesOnBed } from '../influences';
import type { Tree } from '../types';
import {
  type BedWaterInput,
  buildTimeline,
  byDryness,
  computeBedWater,
  computePlotWater,
  plotInfluences,
  wateringAdvice,
} from '.';
import {
  amend,
  cropOf,
  felt,
  makeBed,
  makePlanting,
  meta,
  pouring,
  steady,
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
    expect(water.fill).toBeGreaterThanOrEqual(0);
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
    expect(reasons.map((r) => r.kind)).toEqual(['rain', 'et', 'critical-stage']);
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

  it('fleece lets rain through', () => {
    const weather = steady({ ...MONTH, rain: { [ago(1)]: 90 } });
    expect(run({ weather, bed: makeBed({ cover: 'fleece' }) }).state).toBe('wet');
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
    expect(off.depletionMm).toBeCloseTo(run({ weather: wetWeek }).depletionMm, 1);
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
  const at = (x: number) => {
    const bed = makeBed({ shape: { type: 'rect', x, y: -50, w: 100, h: 100 } });
    const influences = { ...influencesOnBed(bed, around), shadeByMonth: [] }; // roots only
    return run({ bed, influences, weather: dryFor(3) });
  };

  it('loses about 0.75 mm a day more under the canopy, as in the worked example', () => {
    const extra = (at(-50).depletionMm - at(600).depletionMm) / 3;
    expect(extra).toBeGreaterThan(0.75 * 0.9);
    expect(extra).toBeLessThan(0.75 * 1.1);
  });

  it('names the tree and what it adds', () => {
    const tree = at(-50).reasons.find((r) => r.kind === 'tree');
    expect(tree).toMatchObject({ treeId: 'apple' });
    expect(tree?.kind === 'tree' && tree.sharePct).toBeGreaterThan(13);
    expect(tree?.kind === 'tree' && tree.sharePct).toBeLessThan(25);
    expect(at(600).reasons.some((r) => r.kind === 'tree')).toBe(false);
  });
});

describe('what grows there', () => {
  it('changing crops mid-season carries the state over without a jump', () => {
    const swap = ago(3);
    const early = makePlanting({ actual: { plantOut: ago(90), clear: swap } });
    const leeks = makePlanting({ cropId: 'leek', actual: { plantOut: swap }, methodId: 'sets' });
    const { series } = run({ plantings: [early, leeks], weather: dryFor(8) });
    const kept = (date: string) => series.find((d) => d.date === date);
    const both = run({ plantings: [early, leeks], weather: dryFor(8), today: swap });
    const before = run({ plantings: [early, leeks], weather: dryFor(8), today: ago(4) });
    // One day's drying apart, though the new roots reach a quarter as deep.
    expect(both.fill).toBeLessThan(before.fill);
    expect(before.fill - both.fill).toBeLessThan(0.3);
    expect(kept(swap)?.usedMm).toBeGreaterThan(0);
  });

  it('an empty bed can be dry but asks for nothing', () => {
    const empty = run({ plantings: [], weather: dryFor(30) });
    expect(empty).toMatchObject({
      planted: false,
      state: 'fine',
      needLitres: 0,
      daysUntilWater: null,
    });
    expect(empty.fill).toBeLessThan(0.8);
  });

  it('a plan nobody has carried out is not a crop yet', () => {
    const planned = makePlanting({ plan: { plantOut: { from: ago(30), to: ago(20) } } });
    expect(run({ plantings: [planned] }).planted).toBe(false);
    // With no plan and no dates it was there before the app was.
    expect(run({ plantings: [makePlanting()] }).planted).toBe(true);
    expect(run({ plantings: [makePlanting({ failed: true })] }).planted).toBe(false);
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
});

describe('a soil check', () => {
  it('beats the model and the model carries on from it', () => {
    const weather = dryFor(20);
    expect(run({ weather }).state).toBe('today');
    expect(run({ weather, soilChecks: [felt(TODAY, 'wet')] }).state).toBe('wet');
    expect(run({ weather, soilChecks: [felt(TODAY, 'moist')] }).dryness).toBeCloseTo(0.5, 5);
    expect(run({ weather: dryFor(0), soilChecks: [felt(TODAY, 'dry')] }).state).toBe('today');
    const twoDaysOn = run({ weather, soilChecks: [felt(ago(2), 'wet')] });
    expect(twoDaysOn.depletionMm).toBeCloseTo(2 * 4 * 1.15, 1);
    expect(twoDaysOn.confidence).toBe('high');
    expect(twoDaysOn.reasons[0]).toEqual({ kind: 'soil-check', state: 'wet', date: ago(2) });
  });

  it('counts in order with watering on the same day', () => {
    const check = felt(TODAY, 'dry');
    const drink = pouring(TODAY, 200);
    expect(run({ soilChecks: [check], waterings: [drink] }).state).toBe('wet');
    const later = { ...check, ...meta(), bedId: 'bed' };
    expect(run({ soilChecks: [later], waterings: [drink] }).state).toBe('today');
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
      run({ plantings: [], today, weather: steady({ from: today, to: today, et0Mm: 0 }) }).fill;
    expect(start('2026-01-10')).toBe(1);
    expect(start('2026-06-10')).toBeCloseTo(0.7, 5);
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
    const timeline = buildTimeline({ weather, today: TODAY });
    if (!timeline) throw new Error('no weather');
    return wateringAdvice(run({ weather, ...over }), timeline);
  };

  it('holds off when enough rain is likely', () => {
    expect(advise(20, 80)).toMatchObject({
      action: 'hold-off',
      rain: { mm: 20, date: tomorrow, probPct: 80 },
    });
  });

  it('is less sure when the rain is, and ignores a shower', () => {
    expect(advise(20, 50).action).toBe('maybe-rain');
    expect(advise(20, 20).action).toBe('water');
    expect(advise(4, 95).action).toBe('water');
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

  it("counts today's rain when it is likely, and part of it when it is not", () => {
    const today = (prob: number) => {
      const weather = steady({
        ...MONTH,
        today: ago(1),
        rain: { [TODAY]: 14 },
        prob: { [TODAY]: prob },
      });
      return run({ weather }).series.find((d) => d.when === 'today')?.rainMm;
    };
    expect(today(90)).toBe(14);
    expect(today(35)).toBe(7);
  });
});

describe('the whole plot', () => {
  it('works out every bed and puts the driest first', () => {
    const beds = [makeBed({ id: 'wet' }), makeBed({ id: 'dry' }), makeBed({ id: 'empty' })];
    const plot = {
      ...meta(),
      name: 'Plot',
      widthCm: 1000,
      heightCm: 1000,
      northBearingDeg: 0,
      ground: 'grass' as const,
      defaults: {
        soil: 'loam' as const,
        wateringMethod: 'hose' as const,
        canLitres: 10,
        hoseLitresPerMin: 12,
      },
    };
    const all = computePlotWater({
      plot,
      beds,
      influences: plotInfluences(beds, { plot, trees: [], areas: [], structures: [] }),
      plantings: ['wet', 'dry'].map((bedId) =>
        makePlanting({ bedId, actual: { plantOut: ago(70) } }),
      ),
      cropOf,
      weather: dryFor(10),
      waterings: [pouring(TODAY, 300, { bedId: 'wet' })],
      today: TODAY,
    });
    expect(byDryness(all?.values() ?? []).map((w) => w.bedId)).toEqual(['dry', 'wet', 'empty']);
    expect(all?.get('dry')?.advice.action).toBe('water');
    expect(all?.get('dry')?.needLitres).toBeCloseTo((25 * 3.6) / 0.8, 5); // hoses waste more
  });
});
