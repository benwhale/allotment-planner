import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import { crop, grew } from '../../test/drafting';
import {
  mustCrop,
  starterBeds,
  testAmendment,
  testBed,
  testPlanting,
  testProblemLog,
  testRotation,
} from '../../test/growing';
import { addDays } from '../dates';
import { frostDates } from '../frost';
import type { Bed, Crop, Planting, Problem, Rect } from '../types';
import {
  assign,
  assignSlots,
  bedHistory,
  checkGroup,
  checkPlanting,
  courseFor,
  groundUseOn,
  growingSeason,
  planNextYear,
  type RotationContext,
  rankGroups,
  rotatingBeds,
  rotationCheck,
  rotationOutlook,
  rotationTemplates,
  schemeFrom,
  slotScorer,
  soilDiseases,
} from '.';
import { dueInOn } from './ground';

const problem = (id: string, soilPersistenceYears: number, affects: string[]): Problem => ({
  id,
  name: id,
  kind: 'disease',
  affects,
  activeMonths: [6],
  prevention: [],
  signs: '',
  whatToDo: '',
  soilPersistenceYears,
  sources: [],
});
const problems = [
  problem('clubroot', 20, ['brassica']),
  problem('onion-white-rot', 15, ['allium']),
  problem('late-blight', 4, ['potato', 'tomato']),
  problem('potato-cyst-nematode', 10, ['potato', 'tomato']),
  problem('potato-wart', 20, ['potato']),
];

const context = (plantings: Planting[], over: Partial<RotationContext> = {}): RotationContext =>
  testRotation(plantings, { problems: (id) => problems.find((p) => p.id === id), ...over });

/** Checks one crop in 'bed' in a year. */
const check = (cropId: string, year: number, ctx: RotationContext, from?: string) =>
  rotationCheck(
    { crop: mustCrop(cropId), year, from },
    bedHistory('bed', ctx, year),
    soilDiseases('bed', ctx),
  );

describe('dueInOn', () => {
  const kale = (plan: Planting['plan'], actual: Planting['actual'] = {}) =>
    dueInOn(testPlanting('bed', 'cabbage', 2027, { plan, actual }));
  const plantOut = { from: '2027-06-01', to: '2027-06-15' };

  it('is the day a crop was due, or the day it went in if that was sooner', () => {
    expect(kale({ plantOut })).toBe('2027-06-01');
    expect(kale({ plantOut }, { plantOut: '2027-06-20' })).toBe('2027-06-01');
    expect(kale({ plantOut }, { plantOut: '2027-05-20' })).toBe('2027-05-20');
    expect(kale({}, { sowDirect: '2027-04-03' })).toBe('2027-04-03');
    expect(kale({})).toBeNull();
  });

  it('does not count a seedbed elsewhere', () => {
    const sowDirect = { from: '2027-04-01', to: '2027-04-15' };
    expect(kale({ sowDirect, plantOut }, { sowDirect: '2027-04-03' })).toBe('2027-06-01');
    expect(kale({ sowDirect })).toBe('2027-04-01');
  });
});

describe('groundUseOn', () => {
  const potatoes = (over: Partial<Planting> = {}) =>
    testPlanting('bed', 'potato', 2027, {
      plan: {
        plantOut: { from: '2027-04-10', to: '2027-04-24' },
        clear: { from: '2027-07-06', to: '2027-07-20' },
      },
      ...over,
    });
  const on = (day: string, planting: Planting) =>
    Object.values(groundUseOn(day, planting, mustCrop(planting.cropId)));

  it('takes a crop that nobody logged as late for two months, and then as planted', () => {
    expect(on('2027-03-01', potatoes())).toEqual(['coming', '2027-04-10', '2027-07-20']);
    expect(on('2027-04-30', potatoes())).toEqual(['coming', '2027-04-30', '2027-07-20']);
    expect(on('2027-06-09', potatoes())).toEqual(['coming', '2027-06-09', '2027-07-20']);
    expect(on('2027-06-10', potatoes())).toEqual(['in', '2027-04-10', '2027-07-20']);
    expect(on('2027-07-20', potatoes())).toEqual(['in', '2027-04-10', '2027-07-20']);
    expect(on('2027-07-21', potatoes())).toEqual(['gone']);
  });

  it('goes by what was logged', () => {
    const planted = potatoes({ actual: { plantOut: '2027-04-20' } });
    expect(on('2027-04-19', planted)).toEqual(['coming', '2027-04-20', '2027-07-20']);
    expect(on('2027-04-20', planted)).toEqual(['in', '2027-04-20', '2027-07-20']);
    // It should be over by now, but it is there until somebody says that it is not.
    expect(on('2027-08-20', planted)).toEqual(['in', '2027-04-20', '2027-07-20']);
    const cleared = potatoes({ actual: { plantOut: '2027-04-20', clear: '2027-08-01' } });
    expect(on('2027-07-31', cleared)).toEqual(['in', '2027-04-20', '2027-08-01']);
    expect(on('2027-08-01', cleared)).toEqual(['gone']);
  });

  it('takes one with no end as gone by the summer after its season', () => {
    const leeks = testPlanting('bed', 'leek', 2027, { actual: { plantOut: '2027-06-20' } });
    expect(on('2028-05-31', leeks)).toEqual(['in', '2027-06-20', null]);
    expect(on('2028-06-01', leeks)).toEqual(['gone']);
    const garlic = testPlanting('bed', 'garlic', 2027, { actual: { plantOut: '2026-10-20' } });
    expect(on('2027-09-30', garlic)).toEqual(['in', '2026-10-20', null]);
    expect(on('2027-10-01', garlic)).toEqual(['gone']);
    const rhubarb = testPlanting('bed', 'rhubarb', 2021, { actual: { plantOut: '2020-11-01' } });
    expect(on('2027-06-01', rhubarb)).toEqual(['in', '2020-11-01', null]);
  });

  it('takes one with no dates as there for its season, and the winter after', () => {
    const parsnips = testPlanting('bed', 'parsnip', 2026);
    expect(on('2026-12-24', parsnips)).toEqual(['in', null, null]);
    expect(on('2027-04-30', parsnips)).toEqual(['in', null, null]);
    expect(on('2027-05-01', parsnips)).toEqual(['gone']);
    expect(on('2027-06-01', testPlanting('bed', 'rhubarb', 2021))).toEqual(['in', null, null]);
  });
});

describe('growingSeason', () => {
  it.each([
    // Planted, cleared, harvest year, and the season it counts for.
    ['parsnips', '2026-04-10', '2027-03-01', 2026, 2026],
    ['garlic', '2026-10-15', '2027-07-10', 2027, 2027],
    ['autumn broad beans', '2026-11-05', '2027-07-01', 2027, 2027],
    ['overwintered onions', '2026-08-25', '2027-07-10', 2027, 2027],
    ['spring cabbage', '2026-09-20', '2027-05-20', 2027, 2027],
    ['sprouting broccoli', '2026-06-25', '2027-05-10', 2027, 2026],
    ['sprouting broccoli, end not known', '2026-06-25', null, 2027, 2026],
    ['garlic, end not known', '2026-10-15', null, 2027, 2027],
    ['no dates at all', null, null, 2027, 2027],
  ] as const)('%s', (_, from, to, harvestYear, season) => {
    expect(growingSeason({ from, to }, harvestYear)).toBe(season);
  });
});

describe('bedHistory', () => {
  it('counts only what is on the bed as it is now of a crop from before it shrank', () => {
    const rect = (x: number, w: number): Rect => ({ type: 'rect', x, y: 0, w, h: 100 });
    const earlier = [{ until: '2026-12-01', shape: rect(0, 400), corner: { x: -200, y: 0 } }];
    const bed = { id: 'bed', cover: 'open' as const, shape: rect(200, 200), earlier };
    const shareAt = (region: Rect) => {
      const kale = testPlanting('bed', 'broad-bean', 2026, { region });
      return bedHistory('bed', context([kale], { beds: [bed] }), 2026)[0]?.crops[0]?.share;
    };
    expect(shareAt(rect(-200, 400))).toBeCloseTo(1);
    expect(shareAt(rect(-200, 300))).toBeCloseTo(0.5);
    expect(shareAt(rect(-200, 200))).toBeCloseTo(0);
  });

  it('groups several crops in one year, newest year first', () => {
    const history = bedHistory(
      'bed',
      context([
        testPlanting('bed', 'potato', 2025, { actual: { plantOut: '2025-04-02' } }),
        testPlanting('bed', 'leek', 2025, { actual: { plantOut: '2025-07-10' } }),
        testPlanting('bed', 'onion', 2025, { actual: { plantOut: '2025-03-20' } }),
        testPlanting('bed', 'carrot', 2026),
        testPlanting('other', 'cabbage', 2026),
      ]),
      2026,
    );
    expect(history.map((h) => [h.year, h.groups])).toEqual([
      [2026, ['umbellifer']],
      [2025, ['allium', 'solanaceae']],
    ]);
    expect(history[1]?.crops.map((c) => c.cropId)).toEqual(['onion', 'potato', 'leek']);
  });

  it('counts a perennial in every year until it is cleared', () => {
    const years = (over: Partial<Planting>) =>
      bedHistory('bed', context([testPlanting('bed', 'rhubarb', 2023, over)]), 2027).map(
        (h) => h.year,
      );
    expect(years({})).toEqual([2027, 2026, 2025, 2024, 2023]);
    expect(years({ actual: { clear: '2025-10-01' } })).toEqual([2025, 2024, 2023]);
    expect(years({ actual: { lastHarvest: '2024-07-31' } })).toHaveLength(5);
    const plan = { clear: { from: '2024-10-01', to: '2024-11-01' } };
    expect(years({ plan })).toEqual([2024, 2023]);
    // Pulled out in winter, it was not there for the next season.
    expect(years({ actual: { clear: '2025-02-10' } })).toEqual([2024, 2023]);
    // Planted before it was ready to pick, and counted from then.
    expect(years({ seasonYear: 2025, actual: { plantOut: '2023-11-15' } })).toHaveLength(4);
    // A dead one takes up no more years.
    expect(years({ failed: true, actual: { plantOut: '2022-11-10' } })).toEqual([2023]);
  });

  it('leaves out deleted, unplaced and later plantings, and seed that never came up', () => {
    const history = bedHistory(
      'bed',
      context([
        testPlanting('bed', 'cabbage', 2026, { deletedAt: 1 }),
        testPlanting(null, 'cabbage', 2026),
        testPlanting('bed', 'cabbage', 2028),
        testPlanting('bed', 'carrot', 2026, { failed: true, actual: { sowDirect: '2026-04-10' } }),
        testPlanting('bed', 'tomato', 2026, { failed: true, actual: { plantOut: '2026-06-01' } }),
        // Already growing when it was added, so it has no start date.
        testPlanting('bed', 'leek', 2025, { failed: true }),
      ]),
      2027,
    );
    expect(history.map((h) => [h.year, h.groups])).toEqual([
      [2026, ['solanaceae']],
      [2025, ['allium']],
    ]);
  });

  describe('and a plan that nobody ticked off', () => {
    const april = { from: '2026-04-01', to: '2026-04-20' };
    const carrots = testPlanting('bed', 'carrot', 2026, {
      plan: { sowDirect: april, clear: { from: '2026-09-01', to: '2026-09-30' } },
    });
    const yearsOn = (today: string, planting = carrots, over: Partial<RotationContext> = {}) =>
      bedHistory('bed', context([planting], { today, ...over }), 2027).map((h) => h.year);

    it('count it until it is too late to carry out, and never after that', () => {
      for (const day of ['2025-12-24', '2026-04-10', '2026-05-31']) {
        expect(yearsOn(day), day).toEqual([2026]);
      }
      // Carrots can be sown until the end of May. By June these were never sown.
      for (const day of ['2026-06-01', '2026-09-20', '2027-03-01']) {
        expect(yearsOn(day), day).toEqual([]);
      }
      const next = { crop: mustCrop('carrot'), year: 2027, from: '2027-04-10' };
      const levelOn = (today: string) =>
        rotationCheck(next, bedHistory('bed', context([carrots], { today }), 2027)).level;
      expect(levelOn('2026-05-31')).toBe('caution');
      expect(levelOn('2026-06-01')).toBe('ok');
    });

    it('count it for good once there is any sign that it grew', () => {
      const later = '2027-03-01';
      for (const over of [
        { actual: { sowDirect: '2026-04-10' } },
        { actual: { clear: '2026-09-10' } },
        // There before the app was, so nobody planned it.
        { plan: {} },
        { plan: {}, actual: { clear: '2026-10-31' } },
      ]) {
        expect(yearsOn(later, { ...carrots, ...over }), JSON.stringify(over)).toEqual([2026]);
      }
      const pickedFrom = (plantingId: string) => ({
        harvests: [{ plantingId, date: '2026-07-20' }],
      });
      expect(yearsOn(later, carrots, pickedFrom(carrots.id))).toEqual([2026]);
      expect(yearsOn(later, carrots, pickedFrom('another'))).toEqual([]);
    });

    it('have longer for it under a cover', () => {
      const methods: Crop['methods'] = [
        {
          id: 'direct-sow',
          label: 'Sow direct',
          anchor: 'first-frost',
          sowWeeks: [-14, -10],
          frostShift: 'with-frost',
        },
      ];
      const beans = { ...mustCrop('broad-bean'), methods };
      const crops = () => beans;
      const { firstSafe } = frostDates(null, undefined, 2026);
      const last = addDays(firstSafe, -70);
      const plan = { sowDirect: { from: addDays(last, -28), to: addDays(last, -28) } };
      const sowing = { ...carrots, plan };
      const day = addDays(last, 10);
      expect(yearsOn(day, sowing, { crops })).toEqual([]);
      const beds = [testBed('bed', { cover: 'polytunnel' })];
      expect(yearsOn(day, sowing, { crops, beds })).toEqual([2026]);
    });

    it('take a bed for free when nobody planted the rhubarb', () => {
      const rhubarb = testPlanting('bed', 'rhubarb', 2027, { plan: { sowDirect: april } });
      const openOn = (today: string) =>
        rotatingBeds([testBed('bed')], context([rhubarb], { today }), 2027).length;
      expect(openOn('2026-04-10')).toBe(0);
      expect(openOn('2026-12-24')).toBe(1);
    });
  });

  it('leaves out crops lost in a seedbed, and slow seed that was given up on', () => {
    const years = (cropId: string, over: Partial<Planting>) =>
      bedHistory(
        'bed',
        context([testPlanting('bed', cropId, 2027, { failed: true, ...over })]),
        2028,
      ).map((h) => h.year);
    // Raised in a seedbed elsewhere, and dead before they were moved to this bed.
    expect(
      years('leek', {
        plan: { plantOut: { from: '2027-06-10', to: '2027-06-24' } },
        actual: { sowDirect: '2027-03-20', clear: '2027-06-01' },
      }),
    ).toEqual([]);
    // Seven weeks is not long for parsnips to come up in and grow, and four months is.
    const sowDirect = '2027-03-01';
    expect(years('parsnip', { actual: { sowDirect, clear: '2027-04-20' } })).toEqual([]);
    expect(years('parsnip', { actual: { sowDirect, clear: '2027-07-01' } })).toEqual([2027]);
  });

  it('allows for how long the seed takes, where the crop says', () => {
    const parsnip = mustCrop('parsnip');
    const years = (germinationDays?: [number, number]) => {
      const methods = parsnip.methods.map((m) => ({
        ...m,
        ...(germinationDays && { germinationDays }),
      }));
      const actual = { sowDirect: '2027-03-01', clear: '2027-05-01' };
      const lost = testPlanting('bed', 'parsnip', 2027, { failed: true, actual });
      return bedHistory('bed', context([lost], { crops: () => ({ ...parsnip, methods }) }), 2028);
    };
    expect(years()).toHaveLength(1);
    expect(years([14, 28])).toHaveLength(0);
  });

  it('counts a clover ley in every summer it stood', () => {
    const clover = (dugIn: string) =>
      context([], {
        amendments: [
          testAmendment('bed', 'green-manure-sown', '2025-04-20', { material: 'Red clover' }),
          testAmendment('bed', 'green-manure-dug-in', dugIn),
        ],
      });
    const years = (dugIn: string) => bedHistory('bed', clover(dugIn), 2028).map((h) => h.year);
    expect(years('2027-03-20')).toEqual([2026, 2025]);
    expect(years('2027-07-15')).toEqual([2027, 2026, 2025]);
    expect(check('broad-bean', 2027, clover('2027-03-20'), '2027-04-20')).toMatchObject({
      level: 'caution',
      lastYear: 2026,
    });
  });

  it('includes a green manure from the ledger', () => {
    const amendments = [
      testAmendment('bed', 'green-manure-sown', '2026-08-20', { material: 'Mustard' }),
    ];
    expect(bedHistory('bed', context([], { amendments }), 2027)[0]?.groups).toEqual(['brassica']);
  });

  // However late it is dug in, and however it was recorded.
  it.each([null, '2027-03-20', '2027-04-25'])(
    'counts autumn mustard before the next year’s crop, dug in on %s',
    (dugIn) => {
      const sown = '2026-09-10';
      const amendments = [
        testAmendment('bed', 'green-manure-sown', sown, { material: 'Mustard' }),
        ...(dugIn ? [testAmendment('bed', 'green-manure-dug-in', dugIn)] : []),
      ];
      const planting = testPlanting('bed', 'mustard', 2027, {
        actual: { sowDirect: sown, ...(dugIn ? { clear: dugIn } : {}) },
      });
      const beans = testPlanting('bed', 'broad-bean', 2026);
      for (const ctx of [context([beans], { amendments }), context([beans, planting])]) {
        expect(bedHistory('bed', ctx, 2027).map((h) => [h.year, h.groups])).toEqual([
          [2026, ['legume', 'brassica']],
        ]);
        expect(check('cabbage', 2027, ctx, '2027-06-10').level).toBe('caution');
        expect(check('cabbage', 2027, ctx).level).toBe('caution');
        expect(rankGroups('bed', ctx, 2027).at(-1)).toMatchObject({
          group: 'brassica',
          level: 'caution',
        });
      }
    },
  );

  it('counts spring mustard before that year’s crop', () => {
    const amendments = [
      testAmendment('bed', 'green-manure-sown', '2027-03-15', { material: 'Mustard' }),
    ];
    const ctx = context([], { amendments });
    expect(check('cabbage', 2027, ctx, '2027-07-01').level).toBe('caution');
    expect(check('cabbage', 2027, ctx).level).toBe('caution');
    expect(rankGroups('bed', ctx, 2027).at(-1)).toMatchObject({
      group: 'brassica',
      level: 'caution',
      yearsSince: 0,
    });
    // Sown after them, it is the mustard that has to wait.
    const later = [
      testAmendment('bed', 'green-manure-sown', '2027-09-15', { material: 'Mustard' }),
    ];
    expect(check('cabbage', 2027, context([], { amendments: later })).level).toBe('ok');
    const cabbages = context([testPlanting('bed', 'cabbage', 2027)]);
    expect(check('mustard', 2027, cabbages, '2027-09-15').level).toBe('caution');
  });

  it('remembers a crop that died late, though it was sown where it grew', () => {
    const sown = (clear: string) =>
      context([
        testPlanting('bed', 'cabbage', 2026, {
          failed: true,
          actual: { sowDirect: '2026-05-10', clear },
        }),
      ]);
    expect(bedHistory('bed', sown('2026-09-01'), 2027)).toHaveLength(1);
    expect(bedHistory('bed', sown('2026-06-01'), 2027)).toHaveLength(0);
  });
});

describe('rotationCheck', () => {
  it('warns about brassicas the year after brassicas, and says why', () => {
    const ctx = context([testPlanting('bed', 'cabbage', 2026)]);
    expect(check('purple-sprouting-broccoli', 2027, ctx)).toEqual({
      level: 'caution',
      reasons: [{ kind: 'rotation', group: 'brassica', lastYear: 2026, minGapYears: 3 }],
      lastYear: 2026,
      hasCompany: false,
      season: 2027,
      repeat: 1,
    });
  });

  it('warns about potatoes within three years, counting tomatoes', () => {
    const ctx = context([testPlanting('bed', 'tomato', 2024)]);
    expect(['2025', '2026', '2027'].map((y) => check('potato', Number(y), ctx).level)).toEqual([
      'caution',
      'caution',
      'ok',
    ]);
    // Once the gap is long enough, it still says when they were last here.
    expect(check('potato', 2027, ctx).reasons).toHaveLength(1);
  });

  it('lets peas and beans back sooner, and is silent with no history', () => {
    const ctx = context([testPlanting('bed', 'broad-bean', 2026)]);
    expect(check('broad-bean', 2027, ctx).level).toBe('caution');
    expect(check('broad-bean', 2028, ctx).level).toBe('ok');
    expect(check('onion', 2027, ctx)).toEqual({
      level: 'ok',
      reasons: [],
      lastYear: null,
      hasCompany: false,
      season: 2027,
      repeat: 0,
    });
  });

  it('knows of others of its group in the same season, unless they are over by then', () => {
    const actual = { sowDirect: '2026-11-05' };
    const ctx = context([testPlanting('bed', 'broad-bean', 2027, { actual })]);
    const peas = { crop: ctx.crops('broad-bean') as Crop, year: 2027, from: '2027-03-10' };
    const history = bedHistory('bed', ctx, 2027);
    expect(rotationCheck(peas, history)).toMatchObject({ level: 'ok', hasCompany: true });
    const onions = { ...peas, crop: ctx.crops('onion') as Crop };
    expect(rotationCheck(onions, history).hasCompany).toBe(false);
    const over = context([
      testPlanting('bed', 'broad-bean', 2027, { actual: { ...actual, clear: '2027-06-20' } }),
    ]);
    const late = { ...peas, from: '2027-07-01' };
    expect(rotationCheck(late, bedHistory('bed', over, 2027))).toMatchObject({
      level: 'caution',
      hasCompany: false,
    });
  });

  it('uses the most recent of several earlier years', () => {
    const ctx = context([
      testPlanting('bed', 'cabbage', 2023),
      testPlanting('bed', 'cabbage', 2025),
    ]);
    expect(check('cabbage', 2027, ctx)).toMatchObject({ level: 'caution', lastYear: 2025 });
  });

  it('leaves perennials alone', () => {
    const ctx = context([testPlanting('bed', 'rhubarb', 2024)]);
    expect(check('rhubarb', 2027, ctx).level).toBe('ok');
  });

  it('counts mustard as a brassica, before and after cabbages', () => {
    const grown = context([testPlanting('bed', 'mustard', 2026)]);
    expect(check('cabbage', 2027, grown).level).toBe('caution');
    const ledger = context([], {
      amendments: [
        testAmendment('bed', 'green-manure-sown', '2026-08-20', { material: 'white mustard' }),
      ],
    });
    expect(check('cabbage', 2027, ledger).level).toBe('caution');
    expect(check('mustard', 2027, context([testPlanting('bed', 'cabbage', 2026)])).level).toBe(
      'caution',
    );
    expect(check('phacelia', 2027, context([testPlanting('bed', 'phacelia', 2026)])).level).toBe(
      'ok',
    );
  });

  it('lets flexible crops return once, but not three years in a row', () => {
    const once = context([testPlanting('bed', 'courgette', 2026)]);
    expect(check('courgette', 2027, once).level).toBe('ok');
    const twice = context([
      testPlanting('bed', 'courgette', 2025),
      testPlanting('bed', 'courgette', 2026),
    ]);
    expect(check('courgette', 2027, twice)).toMatchObject({
      level: 'caution',
      reasons: [{ kind: 'rotation', group: 'cucurbitaceae', lastYear: 2026 }],
    });
    expect(check('courgette', 2027, once).lastYear).toBe(2026);
    // Lettuce is flexible too, but it is a different family.
    expect(check('lettuce', 2027, twice)).toMatchObject({ level: 'ok', lastYear: null });
  });

  it('sees a repeat within one year, but not crops that share the bed', () => {
    const ctx = context([
      testPlanting('bed', 'cabbage', 2027, {
        actual: { plantOut: '2027-03-01', clear: '2027-06-10' },
      }),
    ]);
    expect(check('cabbage', 2027, ctx, '2027-07-01')).toMatchObject({
      level: 'caution',
      lastYear: 2027,
    });
    expect(check('cabbage', 2027, ctx, '2027-05-01').level).toBe('ok');
    expect(check('cabbage', 2027, ctx).level).toBe('ok');
  });

  it('treats a crop that overwintered as last year’s, though it was cleared this year', () => {
    const grown = (cropId: string, plantOut: string, clear: string) =>
      context([testPlanting('bed', cropId, 2027, { actual: { plantOut, clear } })]);
    const garlic = grown('onion', '2026-10-15', '2027-07-05');
    expect(check('leek', 2027, garlic, '2027-07-15').level).toBe('caution');
    const broccoli = grown('purple-sprouting-broccoli', '2026-06-25', '2027-05-10');
    expect(check('cabbage', 2027, broccoli, '2027-06-10').level).toBe('caution');
    // The RHS three-year plan: brassicas in 2026, and again in 2029.
    expect(check('cabbage', 2028, broccoli, '2028-06-10').level).toBe('caution');
    expect(check('cabbage', 2029, broccoli, '2029-06-10').level).toBe('ok');
  });

  it('counts from when broccoli is planted, not from when it is picked', () => {
    const ctx = context([testPlanting('bed', 'cabbage', 2026)]);
    const broccoli = testPlanting('bed', 'purple-sprouting-broccoli', 2028, {
      plan: {
        plantOut: { from: '2027-06-20', to: '2027-07-05' },
        clear: { from: '2028-04-30', to: '2028-05-07' },
      },
    });
    expect(checkPlanting(broccoli, ctx)).toMatchObject({ level: 'caution', season: 2027 });
  });

  it('eases off when the earlier crop was in another part of the bed', () => {
    const half = (x: number): Rect => ({ type: 'rect', x, y: 0, w: 150, h: 120 });
    const ctx = context([testPlanting('bed', 'cabbage', 2026, { region: half(0) })]);
    const level = (x: number, year = 2027) =>
      rotationCheck(
        { crop: mustCrop('cabbage'), year, region: half(x) },
        bedHistory('bed', ctx, year),
      ).level;
    expect([level(0), level(150), level(150, 2028)]).toEqual(['caution', 'ok', 'ok']);
  });
});

describe('soil diseases', () => {
  it('keeps alliums out of a bed with white rot', () => {
    const ctx = context([], {
      problemLogs: [testProblemLog('2026-06-20', 'onion-white-rot', { bedId: 'bed' })],
    });
    expect(check('leek', 2030, ctx)).toEqual({
      level: 'avoid',
      reasons: [{ kind: 'soil-disease', problemId: 'onion-white-rot', untilYear: 2041 }],
      lastYear: null,
      hasCompany: false,
      season: 2030,
      repeat: 0,
    });
    expect(check('leek', 2041, ctx).level).toBe('ok');
    expect(check('carrot', 2027, ctx).level).toBe('ok');
  });

  it('eases clubroot after seven years, or for a resistant variety, but never forgets it', () => {
    const ctx = context([], {
      problemLogs: [
        testProblemLog('2026-08-20', 'clubroot', { bedId: 'bed', resolvedAt: '2026-10-01' }),
      ],
    });
    expect(check('cabbage', 2032, ctx).level).toBe('avoid');
    expect(check('cabbage', 2033, ctx).level).toBe('caution');
    expect(check('cabbage', 2046, ctx).level).toBe('ok');
    const cabbage = mustCrop('cabbage');
    const resistant = rotationCheck(
      { crop: cabbage, year: 2028, variety: cabbage.varieties[0] },
      [],
      soilDiseases('bed', ctx),
    );
    expect(resistant.level).toBe('caution');
  });

  it('follows a problem logged on a planting to its bed', () => {
    const potatoes = testPlanting('bed', 'potato', 2026);
    const ctx = context([potatoes], {
      problemLogs: [testProblemLog('2026-08-01', 'late-blight', { plantingId: potatoes.id })],
    });
    expect(check('potato', 2029, ctx)).toMatchObject({ level: 'caution' });
    expect(check('potato', 2030, ctx).level).toBe('ok');
  });

  it('rules out a group for its main crops, and only warns about it for one of them', () => {
    const found = (problemId: string) =>
      context([], { problemLogs: [testProblemLog('2024-08-01', problemId, { bedId: 'bed' })] });
    const last = (problemId: string) => rankGroups('bed', found(problemId), 2027).at(-1);
    expect(last('potato-cyst-nematode')).toMatchObject({
      group: 'solanaceae',
      level: 'avoid',
      reasons: [{ kind: 'soil-disease', problemId: 'potato-cyst-nematode' }],
    });
    expect(last('potato-wart')).toMatchObject({ group: 'solanaceae', level: 'caution' });
    expect(check('potato', 2027, found('potato-wart')).level).toBe('avoid');
    expect(check('tomato', 2027, found('potato-wart')).level).toBe('ok');

    const beds = [testBed('bed', { rotationSlot: 0 })];
    const outlook = rotationOutlook(beds, schemeFrom(3, 2027), found('potato-wart'), 2027);
    expect(outlook).toMatchObject([{ course: ['solanaceae'], level: 'caution' }]);
  });

  it('counts from the latest time it was seen, and not before the first', () => {
    const ctx = context([], {
      problemLogs: ['2024-06-01', '2026-06-01'].map((date) =>
        testProblemLog(date, 'onion-white-rot', { bedId: 'bed' }),
      ),
    });
    expect(soilDiseases('bed', ctx)).toMatchObject([{ seenYear: 2026, persistsUntilYear: 2041 }]);
  });
});

describe('checkPlanting', () => {
  it('does not compare a planting with itself', () => {
    const [before, now] = [
      testPlanting('bed', 'cabbage', 2025),
      testPlanting('bed', 'cabbage', 2027),
    ];
    const ctx = context([before, now]);
    expect(checkPlanting(before, ctx)?.level).toBe('ok');
    expect(checkPlanting(now, ctx)).toMatchObject({ level: 'caution', lastYear: 2025 });
    expect(checkPlanting(testPlanting(null, 'cabbage', 2027), ctx)).toBeNull();
  });
});

describe('templates', () => {
  it('follow the RHS plans', () => {
    // Year by year for the first section, from https://www.rhs.org.uk/vegetables/crop-rotation
    const first = (years: 3 | 4) =>
      Array.from({ length: years }, (_, y) => courseFor(schemeFrom(years, 2027), 0, 2027 + y)[0]);
    expect(first(3)).toEqual(['solanaceae', 'legume', 'brassica']);
    expect(first(4)).toEqual(['legume', 'brassica', 'solanaceae', 'allium']);
    expect(courseFor(schemeFrom(4, 2027), 0, 2026)).toEqual(['allium', 'umbellifer', 'chenopod']);
    expect(courseFor(schemeFrom(4, 2027), 3, 2028)).toEqual(['legume']);
  });

  it('leave every group a long enough gap', () => {
    for (const years of [3, 4] as const) {
      const scheme = schemeFrom(years, 2027);
      const grown: Planting[] = [];
      const crops = { brassica: 'cabbage', legume: 'broad-bean', allium: 'onion' } as const;
      for (let year = 2027; year < 2027 + years * 2; year++) {
        for (const [group, crop] of Object.entries(crops)) {
          if (!courseFor(scheme, 0, year).includes(group)) continue;
          expect(check(crop, year, context(grown)).level).toBe('ok');
          grown.push(testPlanting('bed', crop, year));
        }
      }
    }
  });
});

describe('the starter plot', () => {
  const beds = starterBeds();
  // What is growing there now, as in docs/starter-plot.json.
  const now = [
    testPlanting('Bed 1', 'parsnip', 2026),
    testPlanting('Bed 8', 'leek', 2026),
    testPlanting('Bed 6', 'purple-sprouting-broccoli', 2026),
    testPlanting('Rhubarb bed', 'rhubarb', 2026),
  ];
  const ctx = context(now);

  it.each([3, 4] as const)('fits a %i-year template and suggests next year', (years) => {
    const scheme = schemeFrom(years, 2027);
    const slots = assignSlots(beds, scheme, ctx, 2027);
    const names = Array.from({ length: 9 }, (_, i) => `Bed ${i + 1}`);
    expect(Object.keys(slots).toSorted()).toEqual(names);

    const sizes = rotationTemplates[years].courses.map(
      (_, slot) => Object.values(slots).filter((s) => s === slot).length,
    );
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);

    const placed = beds.map((b): Bed => ({ ...b, rotationSlot: slots[b.name] }));
    const outlook = rotationOutlook(placed, scheme, ctx, 2027);
    expect(outlook).toHaveLength(9);
    expect(outlook.map((o) => o.level)).toEqual(outlook.map(() => 'ok'));
    const due = (bed: string) => outlook.find((o) => o.bedId === bed)?.course;
    expect(due('Bed 6')).not.toContain('brassica');
    expect(due('Bed 8')).not.toContain('allium');
    expect(due('Bed 1')).not.toContain('umbellifer');
  });

  it.each([3, 4] as const)('finds the best share-out for %i years', (years) => {
    const scheme = schemeFrom(years, 2027);
    const { beds: shared, costOf } = slotScorer(beds, scheme, ctx, 2027);
    const slots = assignSlots(beds, scheme, ctx, 2027);
    // Every way to give nine beds to three or four parts.
    let best = Number.POSITIVE_INFINITY;
    for (let n = 0; n < years ** shared.length; n++) {
      best = Math.min(best, costOf(shared.map((_, i) => Math.floor(n / years ** i) % years)));
    }
    expect(costOf(shared.map((b) => slots[b.id] ?? -1))).toBeCloseTo(best, 6);
  });

  it('keeps the beds of one part next to each other', () => {
    const slots = assignSlots(beds, schemeFrom(4, 2027), ctx, 2027);
    // The right-hand column of three takes the potatoes.
    expect(new Set([slots['Bed 3'], slots['Bed 6'], slots['Bed 9']]).size).toBe(1);
  });

  it('keeps a group off ground that holds its disease', () => {
    const scheme = schemeFrom(3, 2027);
    const clean = assignSlots(beds, scheme, ctx, 2027);
    const brassicas = Object.keys(clean).filter((id) =>
      courseFor(scheme, clean[id] ?? -1, 2027).includes('brassica'),
    );
    const sick = brassicas[0] ?? '';
    const infected = context(now, {
      problemLogs: [testProblemLog('2026-08-20', 'clubroot', { bedId: sick })],
    });
    const slot = assignSlots(beds, scheme, infected, 2027)[sick] ?? -1;
    expect(courseFor(scheme, slot, 2027)).not.toContain('brassica');
    const due = checkGroup(
      'brassica',
      bedHistory(sick, infected, 2027),
      soilDiseases(sick, infected),
      2027,
    );
    expect(due.level).toBe('avoid');
  });

  it('does not take autumn mustard for the crop to plan around', () => {
    const amendments = beds.map((b) =>
      testAmendment(b.id, 'green-manure-sown', '2026-09-10', { material: 'Mustard' }),
    );
    // Only this bed is clear of it, so the brassicas belong here.
    const mustard = context([], { amendments: amendments.filter((a) => a.bedId !== 'Bed 5') });
    for (const years of [3, 4] as const) {
      const scheme = schemeFrom(years, 2027);
      const slots = assignSlots(beds, scheme, mustard, 2027);
      expect(courseFor(scheme, slots['Bed 5'] ?? -1, 2027)).toContain('brassica');
    }
  });

  it('does not follow this spring’s mustard with brassicas', () => {
    const scheme = schemeFrom(4, 2027);
    for (const { id } of beds) {
      const amendments = [
        testAmendment(id, 'green-manure-sown', '2027-03-15', { material: 'Mustard' }),
      ];
      const slot = assignSlots(beds, scheme, context(now, { amendments }), 2027)[id] ?? -1;
      expect(courseFor(scheme, slot, 2027)).not.toContain('brassica');
    }
  });

  it('respects a crop that is already planned', () => {
    const planned = context([...now, testPlanting('Bed 2', 'cabbage', 2027)]);
    const scheme = schemeFrom(4, 2027);
    const slot = assignSlots(beds, scheme, planned, 2027)['Bed 2'] ?? -1;
    expect(courseFor(scheme, slot, 2027)).toContain('brassica');
  });

  it('moves this year on to fresh beds', () => {
    const plan = planNextYear(beds, ctx, 2026);
    expect(plan.year).toBe(2027);
    expect(plan.moves.map((m) => m.fromBedId)).toEqual(['Bed 1', 'Bed 6', 'Bed 8']);
    for (const move of plan.moves) {
      expect(move.level).toBe('ok');
      expect(move.toBedId).not.toBe(move.fromBedId);
      expect(move.toBedId).toMatch(/^Bed \d$/);
    }
    expect(new Set(plan.moves.map((m) => m.toBedId)).size).toBe(3);
  });

  it('moves crops to where the template wants them', () => {
    const scheme = schemeFrom(4, 2027);
    const slots = assignSlots(beds, scheme, ctx, 2027);
    const placed = beds.map((b): Bed => ({ ...b, rotationSlot: slots[b.name] }));
    for (const move of planNextYear(placed, ctx, 2026, scheme).moves) {
      const crop = mustCrop(move.plantings[0]?.cropId ?? '');
      expect(courseFor(scheme, slots[move.toBedId ?? ''] ?? -1, 2027)).toContain(
        crop.rotationGroup,
      );
    }
  });
});

describe('without a template', () => {
  it('ranks groups by what the bed grew last', () => {
    const ctx = context([
      testPlanting('bed', 'broad-bean', 2026),
      testPlanting('bed', 'cabbage', 2024),
      testPlanting('bed', 'onion', 2025),
    ]);
    const ranked = rankGroups('bed', ctx, 2027);
    expect(ranked[0]).toMatchObject({ group: 'brassica', level: 'ok', yearsSince: 3 });
    expect(ranked.map((r) => r.level)).toEqual(['ok', 'ok', 'ok', 'ok', 'caution', 'caution']);
  });

  it('puts a diseased group last', () => {
    const ctx = context([], {
      problemLogs: [testProblemLog('2026-06-20', 'onion-white-rot', { bedId: 'bed' })],
    });
    const ranked = rankGroups('bed', ctx, 2027);
    expect(ranked.at(-1)).toMatchObject({ group: 'allium', level: 'avoid' });
  });

  it('has nothing to say about perennial beds', () => {
    const beds = [testBed('bed'), testBed('fruit', { use: 'perennial' })];
    const ctx = context([testPlanting('bed', 'rhubarb', 2024)]);
    expect(rotationOutlook(beds, undefined, ctx, 2027)).toEqual([]);
    expect(rotationOutlook(beds, undefined, context([]), 2027)).toMatchObject([
      { bedId: 'bed', course: null, level: 'ok', reasons: [] },
    ]);
  });
});

describe('planNextYear', () => {
  it('leaves planned beds alone, and says when there is no room', () => {
    const beds = [testBed('a'), testBed('b')];
    const ctx = context([
      testPlanting('a', 'cabbage', 2026),
      testPlanting('b', 'onion', 2026),
      testPlanting('b', 'carrot', 2027),
    ]);
    const plan = planNextYear(beds, ctx, 2026);
    expect(plan.alreadyPlanned).toEqual(['b']);
    // Only bed a is free. The onions may go there; the cabbages have nowhere to go.
    expect(plan.moves).toMatchObject([
      { fromBedId: 'a', toBedId: null, level: null, checks: {} },
      { fromBedId: 'b', toBedId: 'a', level: 'ok' },
    ]);
  });
});

describe('planNextYear, crops that stand over winter', () => {
  const beds = [testBed('a'), testBed('b')];
  const moves = (plantings: Planting[]) => {
    const plan = planNextYear(beds, context(plantings), 2026);
    return { ...plan, moves: plan.moves.map((m) => [m.fromBedId, m.toBedId, m.level]) };
  };
  const cabbages = testPlanting('a', 'cabbage', 2026);
  const onions = testPlanting('b', 'onion', 2026);

  it('uses a bed whose green manure is gone by summer, or whose crop failed', () => {
    const swapped = [
      ['a', 'b', 'ok'],
      ['b', 'a', 'ok'],
    ];
    const rye = testPlanting('b', 'phacelia', 2027, {
      actual: { sowDirect: '2026-10-10' },
      plan: { clear: { from: '2027-03-01', to: '2027-03-20' } },
    });
    const dead = testPlanting('b', 'broad-bean', 2027, {
      failed: true,
      actual: { plantOut: '2026-11-01' },
    });
    expect(moves([cabbages, onions, rye]).moves).toEqual(swapped);
    expect(moves([cabbages, onions, dead]).moves).toEqual(swapped);
    // One that is the crop for the summer does fill the bed.
    const summer = testPlanting('b', 'phacelia', 2027, {
      plan: {
        sowDirect: { from: '2027-04-10', to: '2027-04-20' },
        clear: { from: '2027-08-20', to: '2027-09-01' },
      },
    });
    expect(moves([cabbages, onions, summer]).alreadyPlanned).toEqual(['b']);
    const ley = testPlanting('b', 'crimson-clover', 2027, {
      actual: { sowDirect: '2026-09-01' },
      plan: { clear: { from: '2027-08-20', to: '2027-09-01' } },
    });
    expect(moves([cabbages, onions, ley]).alreadyPlanned).toEqual(['b']);
    // One for the winter after leaves the summer free, and is not in the way either.
    const later = testPlanting('b', 'phacelia', 2028, {
      plan: {
        sowDirect: { from: '2027-09-10', to: '2027-09-20' },
        clear: { from: '2028-04-15', to: '2028-04-25' },
      },
    });
    const dated = { ...cabbages, actual: { plantOut: '2026-06-10', clear: '2026-10-10' } };
    expect(moves([dated, onions, later]).moves).toEqual(swapped);
    const plan = planNextYear(beds, context([dated, onions, later]), 2026);
    expect(plan.moves.map((m) => m.freeFrom)).toEqual([undefined, undefined]);
  });

  it('moves broccoli that is still standing, and leaves garlic for next year where it is', () => {
    const broccoli = testPlanting('a', 'purple-sprouting-broccoli', 2027, {
      actual: { plantOut: '2026-06-25' },
    });
    const garlic = testPlanting('b', 'onion', 2027, { actual: { plantOut: '2026-10-15' } });
    const plan = moves([broccoli, garlic]);
    // The only free bed is the one it is in. That is worth a warning, but better than no bed.
    expect(plan.moves).toEqual([['a', 'a', 'caution']]);
    expect(plan.alreadyPlanned).toEqual(['b']);
  });

  it('says when the new bed will still be full', () => {
    const potatoes = testPlanting('b', 'potato', 2026, {
      actual: { plantOut: '2026-04-05', clear: '2026-07-20' },
    });
    const broccoli = testPlanting('a', 'purple-sprouting-broccoli', 2027, {
      actual: { plantOut: '2026-06-25' },
      plan: { clear: { from: '2027-04-30', to: '2027-05-07' } },
    });
    const plan = planNextYear(beds, context([potatoes, broccoli]), 2026);
    expect(plan.moves.find((m) => m.fromBedId === 'b')).toMatchObject({
      toBedId: 'a',
      freeFrom: '2027-05-07',
    });
    expect(plan.moves.find((m) => m.fromBedId === 'a')?.freeFrom).toBeUndefined();
    // With another empty bed to go to, they do not wait.
    const more = planNextYear([...beds, testBed('c')], context([potatoes, broccoli]), 2026);
    expect(more.moves.find((m) => m.fromBedId === 'b')?.toBedId).toBe('c');
  });

  it('brings a failed sowing along once', () => {
    const failed = testPlanting('a', 'carrot', 2026, {
      failed: true,
      actual: { sowDirect: '2026-04-10' },
    });
    const again = testPlanting('a', 'carrot', 2026, { actual: { sowDirect: '2026-05-10' } });
    const carried = (plantings: Planting[]) =>
      planNextYear(beds, context(plantings), 2026).moves.flatMap((m) => m.plantings);
    expect(carried([failed, again])).toEqual([again]);
    expect(carried([failed])).toEqual([failed]);
  });

  it('brings a plan along that nobody got round to, and not twice either', () => {
    const april = { from: '2026-04-01', to: '2026-04-20' };
    const missed = testPlanting('a', 'carrot', 2026, { plan: { sowDirect: april } });
    const again = testPlanting('a', 'carrot', 2026, { actual: { sowDirect: '2026-05-10' } });
    const carried = (plantings: Planting[]) =>
      planNextYear([testBed('a')], context(plantings, { today: '2026-12-24' }), 2026).moves;
    expect(carried([missed, again]).flatMap((m) => m.plantings)).toEqual([again]);
    // They never grew in the only bed there is, so it is as good for them as it was.
    expect(carried([missed])).toMatchObject([{ toBedId: 'a', level: 'ok', plantings: [missed] }]);
    expect(carried([again])).toMatchObject([{ toBedId: 'a', level: 'caution' }]);
  });
});

describe('assign', () => {
  const total = (costs: number[][], match: number[]) =>
    match.reduce((sum, col, row) => sum + (col < 0 ? 0 : (costs[row]?.[col] ?? 0)), 0);

  it('agrees with trying every order', () => {
    // A small fixed generator, so that the cases never change.
    let state = 7;
    const next = () => {
      state = (state * 48271) % 2147483647;
      return state % 100;
    };
    const orders = (n: number): number[][] =>
      n === 0
        ? [[]]
        : orders(n - 1).flatMap((o) =>
            Array.from({ length: n }, (_, i) => o.toSpliced(i, 0, n - 1)),
          );
    for (let round = 0; round < 25; round++) {
      const costs = Array.from({ length: 5 }, () => Array.from({ length: 5 }, next));
      const best = Math.min(...orders(5).map((o) => total(costs, o)));
      const match = assign(costs);
      expect(new Set(match).size).toBe(5);
      expect(total(costs, match)).toBe(best);
    }
  });

  it('handles more rows than columns, more columns than rows, and none', () => {
    expect(assign([[5, 1, 9]])).toEqual([1]);
    expect(assign([[5], [1], [9]])).toEqual([-1, 0, -1]);
    expect(assign([])).toEqual([]);
    expect(assign([[], []])).toEqual([-1, -1]);
  });
});

describe('a small patch of a family', () => {
  const parsley = { type: 'rect', x: 260, y: 0, w: 40, h: 120 } as const;
  const quarter = { type: 'rect', x: 0, y: 0, w: 75, h: 120 } as const;
  const other = { type: 'rect', x: 0, y: 0, w: 150, h: 120 } as const;
  const beds = [testBed('bed')];
  const grown = (cropId: string, region?: Rect, year = 2026) =>
    testPlanting('bed', cropId, year, {
      actual: { sowDirect: `${year}-04-05`, clear: `${year}-10-05` },
      ...(region && { region }),
    });
  const carrots = (plantings: Planting[], region?: Rect, over: Partial<RotationContext> = {}) => {
    const ctx = context(plantings, { beds, ...over });
    return rotationCheck(
      { crop: mustCrop('carrot'), year: 2027, ...(region && { region }) },
      bedHistory('bed', ctx, 2027),
      soilDiseases('bed', ctx),
    );
  };

  it('does not hold up the rest of the bed, and is worth a word', () => {
    for (const region of [undefined, other]) {
      const { level, reasons, lastYear, note } = carrots([grown('parsnip', parsley)], region);
      expect({ level, reasons, lastYear }).toEqual({ level: 'ok', reasons: [], lastYear: 2026 });
      const text = region
        ? 'Another part of the bed had the carrot family in 2026, so this part is fine'
        : 'The bed had the carrot family in 2026, but not as a main crop, so this is fine';
      expect(note?.[0]).toEqual({ kind: 'text', text });
      expect(note).toHaveLength(2);
    }
    expect(carrots([grown('parsnip', parsley, 2024)]).note).toBeUndefined();
  });

  it('counts in full on the same ground, and when it was a main crop of the bed', () => {
    expect(carrots([grown('parsnip', parsley)], parsley).level).toBe('caution');
    expect(carrots([grown('parsnip')]).level).toBe('caution');
    expect(carrots([grown('parsnip', other)]).level).toBe('caution');
    // Two patches that make enough between them.
    const patches = [quarter, { ...quarter, x: 200 }].map((region) => grown('parsnip', region));
    expect(carrots(patches).level).toBe('caution');
  });

  it('is said in other words when it was a real share, or in another part', () => {
    const words = (region?: Rect, own?: Rect) => {
      const { level, note } = carrots([grown('parsnip', region)], own);
      return [level, note?.[0]?.kind === 'text' && note[0].text];
    };
    expect(words({ ...quarter, w: 100 })).toEqual([
      'ok',
      expect.stringMatching(
        /^The bed had the carrot family in 2026, but not as a main crop\. It can go in/,
      ),
    ]);
    expect(words(other, { ...other, x: 150 })).toEqual([
      'ok',
      'Another part of the bed had the carrot family in 2026, so this part is fine',
    ]);
  });

  it('says nothing of it beside a real warning', () => {
    const check = carrots([grown('parsnip', parsley), grown('parsnip', undefined, 2025)]);
    expect(check.level).toBe('caution');
    expect(check.note).toBeUndefined();
  });

  it('counts for nothing against a disease of the soil', () => {
    const ctx = context([grown('cabbage', parsley)], {
      beds,
      problemLogs: [testProblemLog('2026-08-01', 'clubroot', { bedId: 'bed' })],
    });
    expect(check('cabbage', 2027, ctx).level).toBe('avoid');
  });

  it('leaves the group open for the bed', () => {
    const level = (region?: Rect) =>
      rankGroups('bed', context([grown('parsnip', region)], { beds }), 2027).find(
        ({ group }) => group === 'umbellifer',
      )?.level;
    expect(level(parsley)).toBe('ok');
    expect(level()).toBe('caution');
  });
});

describe('peppers and aubergines', () => {
  const checkReal = (id: string, before: [string, number][]) => {
    const plantings = before.map(([cropId, year]) => grew(cropId, 'bed', year));
    const ctx = context(plantings, { crops: builtInCatalogue.crop });
    return rotationCheck({ crop: crop(id), year: 2027 }, bedHistory('bed', ctx, 2027)).level;
  };

  it('can go anywhere, and hold up nothing', () => {
    const potatoes: [string, number][] = [
      ['potato-maincrop', 2025],
      ['tomato', 2026],
    ];
    for (const id of ['aubergine', 'chilli', 'sweet-pepper']) {
      expect(checkReal(id, potatoes), id).toBe('ok');
      expect(
        checkReal('potato-maincrop', [
          [id, 2025],
          [id, 2026],
        ]),
        id,
      ).toBe('ok');
    }
  });

  it('are not like tomatoes, which count as potatoes do', () => {
    expect(checkReal('potato-maincrop', [['tomato', 2026]])).toBe('caution');
    expect(checkReal('tomato', [['potato-maincrop', 2026]])).toBe('caution');
  });
});

describe('mixed beds', () => {
  const beds = [testBed('bed')];
  const grown = (cropId: string, from: string, to: string | null, region?: Rect, year = 2026) =>
    testPlanting('bed', cropId, year, {
      actual: { sowDirect: from, ...(to && { clear: to }) },
      ...(region && { region }),
    });
  const following = (cropId: string, plantings: Planting[], year = 2027) => {
    const ctx = context(plantings, { beds });
    return rotationCheck({ crop: mustCrop(cropId), year }, bedHistory('bed', ctx, year));
  };

  it('count a quick crop among others for a part of the bed, though nobody drew where it was', () => {
    const potatoes = grown('potato', '2026-04-01', '2026-06-24');
    // Such as coriander among potatoes, for nine weeks.
    const among = grown('parsnip', '2026-04-15', '2026-06-20');
    const cabbages = grown('cabbage', '2026-06-25', null);
    const all = [potatoes, among, cabbages];
    expect(following('carrot', all)).toMatchObject({ level: 'ok', note: expect.any(Array) });
    expect(following('potato', all).level).toBe('caution');
    // What came after them did not share the ground with them.
    expect(following('cabbage', all)).toMatchObject({ level: 'caution', repeat: 1 });
    expect(following('carrot', [among]).level).toBe('caution');
  });

  it('share a strip out between the rows that were drawn on the whole of it', () => {
    const strip = { type: 'rect', x: 0, y: 78, w: 300, h: 42 } as const;
    const row = (id: string) => grown(id, '2026-04-10', '2026-08-01', strip);
    const alone = following('onion', [row('onion')]).repeat;
    const shared = following('onion', ['onion', 'carrot', 'beetroot'].map(row)).repeat;
    expect(alone).toBeCloseTo(0.35, 1);
    expect(shared).toBeCloseTo(alone / 3, 1);
  });

  it('count for less in a plan the less there was of the family, and the longer ago', () => {
    const whole = (year: number) => [
      grown('onion', `${year}-03-20`, `${year}-08-20`, undefined, year),
    ];
    const mixed = ['onion', 'carrot', 'beetroot'].map((id) =>
      grown(id, '2026-03-20', '2026-08-20'),
    );
    const amounts = [whole(2026), whole(2025), mixed, whole(2024)].map(
      (all) => following('onion', all).repeat,
    );
    expect(amounts[0]).toBe(1);
    expect(amounts[1]).toBe(0.5);
    expect(amounts[2]).toBeCloseTo(1 / 3);
    expect(amounts[3]).toBe(0);
  });

  it('take crops that nobody has a date for as there together, all season', () => {
    const undated = ['onion', 'carrot'].map((id) =>
      testPlanting('bed', id, 2025, { actual: { clear: '2025-12-31' } }),
    );
    expect(following('onion', undated, 2026)).toMatchObject({ level: 'caution', repeat: 0.5 });
  });

  it('keep their main crop when others grow among it', () => {
    const potatoes = grown('potato', '2026-05-25', '2026-10-10');
    const guests = ['lettuce', 'onion'].map((id) => ({
      ...grown(id, '2026-05-25', '2026-10-01'),
      hostId: potatoes.id,
    }));
    const all = [potatoes, ...guests];
    expect(following('potato', all)).toMatchObject({ level: 'caution', repeat: 1 });
    expect(following('onion', all)).toMatchObject({ level: 'ok', note: expect.any(Array) });
  });

  it('are shared with what stays for years, whether or not its first day is known', () => {
    const onions = grown('onion', '2026-03-20', '2026-08-20');
    const repeats = [{}, { actual: { plantOut: '2023-03-01' } }].map((over) => {
      const rhubarb = testPlanting('bed', 'rhubarb', 2023, over);
      return following('onion', [rhubarb, onions]).repeat;
    });
    expect(repeats).toEqual([0.5, 0.5]);
  });

  it('say nothing untrue of a quick crop on all of the bed, or on the same strip', () => {
    const quick = following('cabbage', [grown('cabbage', '2026-04-10', '2026-04-30')]);
    expect(quick.note).toEqual([
      {
        kind: 'text',
        text: 'The bed had brassicas in 2026, but not as a main crop, so this is fine',
      },
    ]);
    const strip = { type: 'rect', x: 0, y: 0, w: 60, h: 120 } as const;
    const ctx = context([grown('parsnip', '2026-04-10', '2026-05-12', strip)], { beds });
    const { note } = rotationCheck(
      { crop: mustCrop('carrot'), year: 2027, region: strip },
      bedHistory('bed', ctx, 2027),
    );
    // Not a word about netting, as the carrots go on that very strip.
    expect(note).toEqual([
      { kind: 'text', text: expect.stringMatching(/another spot is a little better$/) },
    ]);
  });

  it('say what the ground of the new crop had, where the family was on some of it', () => {
    const on = (x: number, w: number): Rect => ({ type: 'rect', x, y: 0, w, h: 120 });
    const words = (before: Rect, region: Rect) => {
      const ctx = context([grown('parsnip', '2026-04-05', '2026-10-05', before)], { beds });
      const history = bedHistory('bed', ctx, 2027);
      const { note } = rotationCheck({ crop: mustCrop('carrot'), year: 2027, region }, history);
      return note?.map((said) => said.kind === 'text' && said.text);
    };
    // It was a main crop of the bed, though not on this ground.
    expect(words(on(0, 180), on(160, 140))).toEqual([
      'Some of this ground had the carrot family in 2026, so this is fine',
    ]);
    // A small patch inside the new ground is not another part of the bed.
    expect(words(on(60, 15), on(0, 240))).toEqual([
      'The bed had the carrot family in 2026, but not as a main crop, so this is fine',
    ]);
  });

  it('are never ruled out for a repeat, only for a disease', () => {
    const every = ['cabbage', 'onion', 'potato', 'carrot', 'broad-bean', 'beetroot'];
    for (const id of every) {
      const years = [2024, 2025, 2026].map((y) =>
        grown(id, `${y}-03-20`, `${y}-09-20`, undefined, y),
      );
      expect(following(id, years).level, id).toBe('caution');
    }
  });
});
