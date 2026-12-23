import { describe, expect, it } from 'vitest';
import {
  mustCrop,
  starterBeds,
  testAmendment,
  testBed,
  testCrops,
  testPlanting,
  testProblemLog,
} from '../../test/growing';
import type { Bed, Planting, Problem, Rect } from '../types';
import {
  assign,
  assignSlots,
  bedHistory,
  checkPlanting,
  courseFor,
  planNextYear,
  type RotationContext,
  rankGroups,
  rotationCheck,
  rotationOutlook,
  rotationTemplates,
  schemeFrom,
  slotScorer,
  soilDiseases,
} from '.';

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
];

const context = (plantings: Planting[], over: Partial<RotationContext> = {}): RotationContext => ({
  plantings,
  crops: testCrops,
  problems: (id) => problems.find((p) => p.id === id),
  ...over,
});

/** Checks one crop in 'bed' in a year. */
const check = (cropId: string, year: number, ctx: RotationContext, from?: string) =>
  rotationCheck(
    { crop: mustCrop(cropId), year, from },
    bedHistory('bed', ctx, year),
    soilDiseases('bed', ctx),
  );

describe('bedHistory', () => {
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
      ]),
      2027,
    );
    expect(history.map((h) => [h.year, h.groups])).toEqual([[2026, ['solanaceae']]]);
  });

  it('includes a green manure from the ledger', () => {
    const amendments = [
      testAmendment('bed', 'green-manure-sown', '2026-08-20', { material: 'Mustard' }),
    ];
    expect(bedHistory('bed', context([], { amendments }), 2027)[0]?.groups).toEqual(['brassica']);
  });
});

describe('rotationCheck', () => {
  it('says no to brassicas the year after brassicas, and why', () => {
    const ctx = context([testPlanting('bed', 'cabbage', 2026)]);
    expect(check('purple-sprouting-broccoli', 2027, ctx)).toEqual({
      level: 'avoid',
      reasons: [{ kind: 'rotation', group: 'brassica', lastYear: 2026, minGapYears: 3 }],
      lastYear: 2026,
    });
  });

  it('warns about potatoes within three years, counting tomatoes', () => {
    const ctx = context([testPlanting('bed', 'tomato', 2024)]);
    expect(['2025', '2026', '2027'].map((y) => check('potato', Number(y), ctx).level)).toEqual([
      'avoid',
      'caution',
      'ok',
    ]);
    // Once the gap is long enough, it still says when they were last here.
    expect(check('potato', 2027, ctx).reasons).toHaveLength(1);
  });

  it('is gentler with peas and beans, and silent with no history', () => {
    const ctx = context([testPlanting('bed', 'broad-bean', 2026)]);
    expect(check('broad-bean', 2027, ctx).level).toBe('caution');
    expect(check('broad-bean', 2028, ctx).level).toBe('ok');
    expect(check('onion', 2027, ctx)).toEqual({ level: 'ok', reasons: [], lastYear: null });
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
    expect(check('cabbage', 2027, grown).level).toBe('avoid');
    const ledger = context([], {
      amendments: [
        testAmendment('bed', 'green-manure-sown', '2026-08-20', { material: 'white mustard' }),
      ],
    });
    expect(check('cabbage', 2027, ledger).level).toBe('avoid');
    expect(check('mustard', 2027, context([testPlanting('bed', 'cabbage', 2026)])).level).toBe(
      'avoid',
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
    // Lettuce is flexible too, but it is a different family.
    expect(check('lettuce', 2027, twice).level).toBe('ok');
  });

  it('sees a repeat within one year, but not crops that share the bed', () => {
    const ctx = context([
      testPlanting('bed', 'cabbage', 2027, {
        actual: { plantOut: '2027-03-01', clear: '2027-06-10' },
      }),
    ]);
    expect(check('cabbage', 2027, ctx, '2027-07-01').level).toBe('caution');
    expect(check('cabbage', 2027, ctx, '2027-05-01').level).toBe('ok');
    expect(check('cabbage', 2027, ctx).level).toBe('ok');
  });

  it('eases off when the earlier crop was in another part of the bed', () => {
    const half = (x: number): Rect => ({ type: 'rect', x, y: 0, w: 150, h: 120 });
    const ctx = context([testPlanting('bed', 'cabbage', 2026, { region: half(0) })]);
    const level = (x: number, year = 2027) =>
      rotationCheck(
        { crop: mustCrop('cabbage'), year, region: half(x) },
        bedHistory('bed', ctx, year),
      ).level;
    expect([level(0), level(150), level(150, 2028)]).toEqual(['avoid', 'caution', 'ok']);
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
    // Only bed a is free. The onions may go there; the cabbages have nowhere good to go.
    expect(plan.moves).toMatchObject([
      { fromBedId: 'a', toBedId: null, level: null, checks: {} },
      { fromBedId: 'b', toBedId: 'a', level: 'ok' },
    ]);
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
