import { describe, expect, it } from 'vitest';
import { addDays, daysBetween } from '../dates';
import { describeReason } from '../reasons';
import { methodOf, midpoint, successionPlan } from '../schedule';
import { frost } from '../schedule/test-crops';
import { aTree } from '../tasks/test-plot';
import type {
  DateWindow,
  Harvest,
  HarvestForecast,
  Observation,
  Planting,
  ProblemLog,
} from '../types';
import { warmthOf } from '../weather';
import { lateCause } from './cause';
import { plotForecasts } from './plot';
import {
  climate,
  cropNamed,
  foresee,
  grown,
  outlookOn,
  picked,
  recordsOf,
  saw,
  weatherOf,
} from './test-season';

const width = ({ firstHarvest: { from, to } }: HarvestForecast) => daysBetween(from, to);
const kinds = ({ basis }: HarvestForecast) => basis.map(({ kind }) => kind);

describe('the weather', () => {
  const corn = grown('sweetcorn', 'direct-sow', '2027-05-16');
  const on = (planting: Planting, byC: number, from = '2027-05-16', to = '2027-06-30') =>
    foresee(planting, to, { outlook: { weather: weatherOf(from, to, byC) } });

  it('changes nothing in a usual year', () => {
    const usual = on(corn, 0);
    expect(Math.abs(usual.driftDays)).toBeLessThanOrEqual(1);
    expect(kinds(usual)).not.toContain('weather-pace');
  });

  it('holds up what warmth brings on, and says by how many days', () => {
    const [usual, cool, warm] = [0, -2.5, 2.5].map((c) => on(corn, c)) as HarvestForecast[];
    const days = daysBetween(usual?.likelyFirst ?? '', cool?.likelyFirst ?? '');
    expect(days).toBeGreaterThanOrEqual(7);
    expect(cool?.status).toBe('late');
    expect(cool?.basis).toContainEqual({ kind: 'weather-pace', days: cool?.driftDays });
    expect(warm?.driftDays).toBeLessThan(-5);
  });

  it('is all one to what goes by the calendar, or by the length of the day', () => {
    for (const planting of [
      grown('broad-bean', 'autumn-direct-sow', '2026-11-05'),
      grown('onion', 'sets', '2027-03-25'),
      grown('garlic', 'autumn-sets', '2026-10-25'),
    ]) {
      const [cool, usual] = [-3, 0].map((c) => on(planting, c, '2027-04-01', '2027-05-20'));
      expect(cool?.firstHarvest).toEqual(usual?.firstHarvest);
    }
  });

  it('is all one under glass, where nobody knows how warm it is', () => {
    const planting = grown('tomato', 'indoor-sow', '2027-04-01', {
      actual: { sowIndoors: '2027-04-01', plantOut: '2027-06-01' },
    });
    const weather = weatherOf('2027-06-01', '2027-07-10', -3);
    const inside = (cover: 'open' | 'greenhouse') => {
      const records = recordsOf({ plantings: [planting] });
      const beds = records.beds.map((bed) => ({ ...bed, cover }));
      return plotForecasts({ ...records, beds }, outlookOn('2027-07-10', { weather })).of.get(
        'tomato',
      );
    };
    expect(inside('greenhouse')?.driftDays).toBe(0);
    expect(inside('open')?.driftDays).toBeGreaterThan(5);
  });

  it('counts until the history of the place has loaded as days, and then as warmth', () => {
    const weather = weatherOf('2027-05-16', '2027-06-30', -2.5);
    const early = foresee(corn, '2027-06-30', { outlook: { weather, climate: null } });
    expect(early.driftDays).toBe(0);
  });
});

describe('what was not seen', () => {
  const beans = grown('broad-bean', 'direct-sow', '2027-03-15');

  it('holds the harvest up when somebody looked for it', () => {
    const today = '2027-06-06';
    const before = foresee(beans, today);
    const now = foresee(beans, today, {
      observations: [saw('broad-bean', today, { milestone: 'first-flower', notYet: true })],
    });
    expect(now.firstHarvest.from > before.firstHarvest.from).toBe(true);
    expect(now.firstHarvest.from >= addDays(today, 30)).toBe(true);
    expect(now.basis).toContainEqual(
      expect.objectContaining({ kind: 'observation', notYet: true }),
    );
    expect(now.nextMilestone?.window.from).toBe('2027-06-07');
  });

  it('is a reason to ask, and not to put the date back in silence', () => {
    const soon = foresee(beans, '2027-05-20');
    const due = soon.nextMilestone?.window.to ?? '';
    const overdue = foresee(beans, addDays(due, 5));
    expect(overdue.status).toBe('check');
    expect(overdue.likelyFirst).toBe(soon.likelyFirst);
    // Somebody who has not said that they flower may well have pods by now.
    expect((overdue.nextMilestone?.window.from ?? '9') <= addDays(due, 5)).toBe(true);
  });

  it('says nothing about a crop that nobody has sown yet', () => {
    const planned = grown('broad-bean', 'direct-sow', '2027-03-15', { actual: {} });
    const now = foresee(planned, '2027-03-10');
    expect(now.status).toBe('on-track');
    expect(now.nextMilestone).toBeUndefined();
    expect(now.basis[0]).toMatchObject({ kind: 'counted-since', planned: true });
    const garlic = foresee(
      grown('garlic', 'autumn-sets', '2027-10-20', { actual: {} }),
      '2027-10-01',
    );
    expect(garlic.nextMilestone).toBeUndefined();
  });
});

describe('what the grower says', () => {
  const beans = grown('broad-bean', 'direct-sow', '2027-03-15');
  const today = '2027-06-28';
  const told = (what: Partial<Observation>, on = today) =>
    foresee(beans, on, { observations: [saw('broad-bean', on, what)] });

  it('goes before the reckoning when it is about being ready', () => {
    expect(told({ readiness: 'ready' }).firstHarvest).toEqual({ from: today, to: today });
    expect(told({ readiness: 'nearly' }).firstHarvest).toEqual({
      from: addDays(today, 2),
      to: addDays(today, 10),
    });
    expect(told({ readiness: 'not-yet' }).firstHarvest.from >= addDays(today, 3)).toBe(true);
  });

  it('nudges the date when it runs behind or ahead, and does not throw it over', () => {
    const on = '2027-05-20';
    const [behind, usual, ahead] = (['behind', 'on-track', 'ahead'] as const).map((vigour) =>
      told({ vigour }, on),
    ) as [HarvestForecast, HarvestForecast, HarvestForecast];
    expect(ahead.likelyFirst < usual.likelyFirst && usual.likelyFirst < behind.likelyFirst).toBe(
      true,
    );
    expect(behind.firstHarvest.to).toBe(usual.firstHarvest.to);
    expect(kinds(behind)).toContain('vigour');
  });

  it('takes a height as a hint only when it is well out', () => {
    const on = '2027-06-01';
    const usual = foresee(beans, on).likelyFirst;
    expect(told({ heightCm: 10 }, on).likelyFirst > usual).toBe(true);
    expect(told({ heightCm: 60 }, on).likelyFirst).toBe(usual);
  });
});

describe('the seasons before', () => {
  const slow = (year: number, share: number): { planting: Planting; harvest: Harvest } => {
    const id = `beet-${year}`;
    const start = `${year}-04-20`;
    const planting = grown('beetroot', 'direct-sow', start, { id });
    const usual = foresee(planting, start, { outlook: { climate: null } }).likelyFirst;
    const first = addDays(start, Math.round(daysBetween(start, usual) * share));
    return { planting, harvest: picked(id, first) };
  };
  const now = (past: ReturnType<typeof slow>[]) =>
    foresee(grown('beetroot', 'direct-sow', '2027-04-20', { id: 'now' }), '2027-05-01', {
      plantings: [
        ...past.map(({ planting }) => planting),
        grown('beetroot', 'direct-sow', '2027-04-20', { id: 'now' }),
      ],
      harvests: past.map(({ harvest }) => harvest),
      outlook: { climate: null },
    });

  it('move the forecast when two of them ran slow, and it says so', () => {
    const forecast = now([slow(2025, 1.1), slow(2026, 1.1)]);
    expect(forecast.driftDays).toBeGreaterThanOrEqual(3);
    const reason = forecast.basis.find(({ kind }) => kind === 'own-record');
    expect(reason).toMatchObject({ seasons: 2, days: forecast.driftDays });
    expect(reason && describeReason(reason)).toMatch(/slower|later/);
  });

  it('hardly move it when only one was odd', () => {
    expect(Math.abs(now([slow(2026, 1.1)]).driftDays)).toBeLessThanOrEqual(3);
    expect(Math.abs(now([slow(2026, 3)]).driftDays)).toBeLessThanOrEqual(7);
  });
});

describe('a series that was spaced by warmth', () => {
  const warmth = warmthOf([], climate, '2027-01-01');
  /** The first of two sowings, sown on its day. */
  const sownOn = (cropId: string, start: string, year: number) => {
    const crop = cropNamed(cropId);
    const choice = { crop, method: methodOf(crop, 'direct-sow') };
    const firstSow = `${year}-${start}`;
    const options = { firstSow, count: 2, intervalDays: 14, warmth };
    const [one] = successionPlan(choice, frost, options).sowings;
    return grown(cropId, 'direct-sow', firstSow, {
      ...one,
      id: `${cropId}-${year}`,
      actual: { sowDirect: firstSow },
    });
  };

  it.each([
    ['lettuce-hearting', '03-27'],
    ['beetroot', '06-25'],
  ])('teaches nothing when %s is picked as planned', (cropId, start) => {
    const now = sownOn(cropId, start, 2027);
    const today = `2027-${start}`;
    const book = foresee(now, today);
    const past = [2025, 2026].map((year) => sownOn(cropId, start, year));
    const harvests = past.map(({ id, plan }) =>
      picked(id, midpoint(plan.firstHarvest as DateWindow)),
    );
    const own = foresee(now, today, { plantings: [...past, now], harvests });
    expect(Math.abs(daysBetween(book.likelyFirst, own.likelyFirst))).toBeLessThanOrEqual(1);
  });
});

describe('the end of the picking', () => {
  const courgette = grown('courgette', 'indoor-sow', '2027-05-01', {
    actual: { sowIndoors: '2027-05-01', plantOut: '2027-05-28', firstHarvest: '2027-07-10' },
  });
  const { durationDays } = cropNamed('courgette').harvest;

  it('comes with the frost for a tender crop, and else after its usual run', () => {
    const forecast = foresee(courgette, '2027-08-01');
    expect(forecast.lastHarvest.to <= addDays(frost.firstMedian, 1)).toBe(true);
    const beans = grown('dwarf-french-bean', 'direct-sow', '2027-05-20', {
      actual: { sowDirect: '2027-05-20', firstHarvest: '2027-07-20' },
    });
    const run = cropNamed('dwarf-french-bean').harvest.durationDays;
    expect(foresee(beans, '2027-07-25').lastHarvest.from).toBe(addDays('2027-07-20', run));
    expect(durationDays).toBeGreaterThan(30);
  });

  it('comes with a frost that has been', () => {
    const weather = weatherOf('2027-09-01', '2027-09-25').map((day) =>
      day.date === '2027-09-24' ? { ...day, tMinC: -2 } : day,
    );
    const forecast = foresee(courgette, '2027-09-25', { outlook: { weather } });
    expect(forecast.lastHarvest.to).toBe('2027-09-24');
    expect(forecast.basis).toContainEqual({ kind: 'ends-with', what: 'frost', date: '2027-09-24' });
  });

  it('comes with bolting and with blight', () => {
    const spinach = grown('spinach', 'direct-sow', '2027-04-01', {
      actual: { sowDirect: '2027-04-01', firstHarvest: '2027-05-20' },
    });
    const bolted = foresee(spinach, '2027-05-28', {
      observations: [saw('spinach', '2027-05-27', { milestone: 'bolting' })],
    });
    expect(bolted.lastHarvest.to).toBe('2027-06-03');

    const tomatoes = grown('tomato', 'indoor-sow', '2027-04-01', {
      actual: { sowIndoors: '2027-04-01', plantOut: '2027-06-01', firstHarvest: '2027-08-10' },
    });
    const blight = {
      id: 'b',
      bedId: '1',
      date: '2027-08-20',
      title: 'Tomato blight',
      severity: 3,
      createdAt: 0,
      updatedAt: 0,
      deletedAt: null,
      rev: 1,
    } as ProblemLog;
    const sick = foresee(tomatoes, '2027-08-21', { problemLogs: [blight] });
    expect(sick.lastHarvest.to).toBe('2027-09-03');
  });

  it('is put off while there is still something to pick, and settled by the last of it', () => {
    const beans = grown('dwarf-french-bean', 'direct-sow', '2027-05-20', {
      actual: { sowDirect: '2027-05-20', firstHarvest: '2027-07-20' },
    });
    const usual = foresee(beans, '2027-07-25').lastHarvest.to;
    const late = addDays(usual, -2);
    const harvests = [picked(beans.id, late)];
    expect(foresee(beans, late, { harvests }).lastHarvest.to).toBe(addDays(late, 7));
    const final = [picked(beans.id, late, { final: true })];
    expect(foresee(beans, late, { harvests: final }).lastHarvest).toEqual({ from: late, to: late });
  });
});

describe('what stays for years', () => {
  const tree = aTree('t', { plantedYear: 2015 });
  const ofTree = (today: string, observations: Observation[] = [], harvests: Harvest[] = []) => {
    const records = recordsOf({ trees: [tree], observations, harvests });
    return plotForecasts(records, outlookOn(today)).of.get('t') as HarvestForecast;
  };
  const inTree = (date: string, what: Partial<Observation>) => saw({ treeId: 't' }, date, what);

  it('moves the season of an apple tree with its blossom, and knows it when it colours', () => {
    const before = ofTree('2027-04-20');
    const late = ofTree('2027-05-30', [inTree('2027-05-29', { milestone: 'full-flower' })]);
    expect(late.likelyFirst > before.likelyFirst).toBe(true);
    expect(width(late)).toBeLessThanOrEqual(width(before));
    const colour = inTree('2027-09-10', { milestone: 'colouring' });
    expect(width(ofTree('2027-09-10', [colour]))).toBeLessThan(width(before));
  });

  it('starts anew every year', () => {
    const seen = [inTree('2026-05-30', { milestone: 'full-flower' })];
    expect(ofTree('2027-04-20', seen)).toEqual(ofTree('2027-04-20'));
  });

  it('goes by its own past when there is one', () => {
    const harvests = ['2025-10-20', '2026-10-24'].map((date) =>
      picked('', date, { treeId: 't', plantingId: undefined }),
    );
    const [book, own] = [ofTree('2027-04-20'), ofTree('2027-04-20', [], harvests)];
    expect(own.likelyFirst > book.likelyFirst).toBe(true);
    expect(width(own)).toBeLessThan(width(book));
    expect(kinds(own)).toContain('own-record');
  });

  it('learns little from a first picking that came long after it could have', () => {
    const tubers = grown('jerusalem-artichoke', 'tubers', '2025-03-10');
    const before = foresee(tubers, '2027-08-01');
    const late = foresee(tubers, '2027-08-01', { harvests: [picked(tubers.id, '2027-02-27')] });
    const later = Date.parse(late.likelyFirst) - Date.parse(before.likelyFirst);
    expect(later / 86_400_000).toBeGreaterThanOrEqual(0);
    expect(later / 86_400_000).toBeLessThanOrEqual(21);
  });

  it('counts strawberries from their flowers, and goes on to next year when they are over', () => {
    const berries = grown('strawberry', 'autumn-plants', '2025-08-20');
    const before = foresee(berries, '2027-05-10');
    const flowers = saw(berries.id, '2027-05-20', { milestone: 'first-flower' });
    const now = foresee(berries, '2027-05-20', { observations: [flowers] });
    expect(width(now)).toBeLessThan(width(before));
    const over = [
      picked(berries.id, '2027-06-20'),
      picked(berries.id, '2027-07-08', { final: true }),
    ];
    expect(foresee(berries, '2027-07-09', { harvests: over }).firstHarvest.from > '2028').toBe(
      true,
    );
  });

  it.each([
    ['strawberry', 'autumn-plants', '2027-08-20'] as const,
    ['asparagus', 'crowns', '2027-06-25'] as const,
  ])(
    'takes a last picking just after the season of %s as the end of that season',
    (crop, how, last) => {
      const actual = { plantOut: '2024-03-20', firstHarvest: '2027-06-10', lastHarvest: last };
      const plant = grown(crop, how, '2024-03-20', { actual });
      const bare = grown(crop, how, '2024-03-20', { actual: { plantOut: '2024-03-20' } });
      for (const today of ['2027-10-01', '2028-06-10']) {
        expect(foresee(plant, today).firstHarvest).toEqual(foresee(bare, today).firstHarvest);
      }
    },
  );
});

describe('why it is late', () => {
  const beans = grown('dwarf-french-bean', 'direct-sow', '2027-05-20');
  const today = '2027-07-10';
  const cause = (planting: Planting, weatherByC: number, around = {}, status = 'late') => {
    const outlook = outlookOn(today, { weather: weatherOf('2027-05-20', today, weatherByC) });
    const [one] = plotForecasts(recordsOf({ plantings: [planting] }), outlook).plantings;
    if (!one) throw new Error('Not there');
    const forecast = { driftDays: 10, status } as HarvestForecast;
    return lateCause(one.planting, forecast, one.signs, one.ctx, around);
  };

  it('names a cold spell, a dry bed, shade and a long wait in pots, each when that is it', () => {
    expect(cause(beans, -2.5)[0]).toMatchObject({ kind: 'temperature' });
    const series = ['06-28', '06-29', '06-30', '07-01'].map((day) => ({
      date: `2027-${day}`,
      state: 'today',
    }));
    expect(cause(beans, 0, { water: { series } })[0]).toEqual({
      kind: 'dry-bed',
      days: 4,
      since: '2027-06-28',
    });
    const shadeByMonth = Array(12).fill(0.5);
    expect(cause(beans, 0, { influences: { shadeByMonth } })[0]).toEqual({
      kind: 'shade',
      sharePct: 50,
    });
    const held = grown('calabrese', 'indoor-sow', '2027-04-10', {
      actual: { sowIndoors: '2027-04-10', plantOut: '2027-06-20' },
    });
    expect(cause(held, 0)[0]).toMatchObject({ kind: 'transplant', date: '2027-06-20' });
  });

  it('has nothing to explain for a crop that is on time', () => {
    expect(cause(beans, -2.5, {}, 'on-track')).toEqual([]);
  });
});

describe('what an independent look found', () => {
  it('keeps to the days from flower to fruit for what is picked over many weeks', () => {
    const canes = grown(
      'autumn-raspberry',
      cropNamed('autumn-raspberry').methods[0]?.id as never,
      '2024-12-01',
      {
        actual: { plantOut: '2024-12-01' },
      },
    );
    const observations = [saw(canes.id, '2027-07-06', { milestone: 'first-flower' })];
    const { likelyFirst, firstHarvest } = foresee(canes, '2027-07-07', { observations });
    expect(firstHarvest.from >= '2027-08-05').toBe(true);
    expect(likelyFirst <= '2027-08-20').toBe(true);

    const crowns = grown('rhubarb', cropNamed('rhubarb').methods[0]?.id as never, '2024-03-01', {
      actual: { plantOut: '2024-03-01' },
    });
    const buds = [saw(crowns.id, '2027-03-11', { milestone: 'bud-burst' })];
    const stalks = foresee(crowns, '2027-03-12', { observations: buds });
    expect(stalks.firstHarvest.from >= '2027-04-10').toBe(true);
    expect(stalks.likelyFirst <= '2027-04-25').toBe(true);
  });

  it('lifts potatoes soon after blight', () => {
    const potatoes = grown('potato-maincrop', 'tubers', '2027-04-20');
    const log = blightOn('potato-maincrop', '2027-07-15');
    const now = foresee(potatoes, '2027-07-20', { problemLogs: [log] });
    expect(now.firstHarvest).toEqual({ from: '2027-07-25', to: '2027-08-05' });
    expect(now.lastHarvest.to <= '2027-08-05').toBe(true);
  });

  it('does not take the mildew of one crop for that of another in the bed', () => {
    const courgettes = grown('courgette', 'direct-sow', '2027-05-28');
    const lettuces = grown('lettuce-hearting', 'direct-sow', '2027-06-01');
    const log = (title: string) => ({
      ...blightOn('courgette', '2027-07-20'),
      plantingId: undefined,
      bedId: '1',
      problemId: undefined,
      title,
    });
    const endWith = (...problemLogs: ReturnType<typeof log>[]) =>
      foresee(courgettes, '2027-07-21', { plantings: [courgettes, lettuces], problemLogs })
        .lastHarvest;
    expect(endWith(log('Lettuce downy mildew'))).toEqual(endWith());
    expect(endWith(log('Mildew on the courgettes'))).not.toEqual(endWith());
    expect(endWith(log('Powdery mildew'))).not.toEqual(endWith());
  });

  it('forgets what stood in the bed years ago', () => {
    const tomatoes = grown('tomato', 'indoor-sow', '2027-03-25', {
      actual: { sowIndoors: '2027-03-25', plantOut: '2027-06-05' },
    });
    const old = grown('potato-maincrop', 'tubers', '2024-04-20', {
      actual: { sowDirect: '2024-04-20', clear: '2024-09-10' },
    });
    const { plantingId: _, ...rest } = blightOn('tomato', '2027-08-10');
    const log = { ...rest, bedId: '1', title: 'Potato blight' };
    const end = (...plantings: Planting[]) =>
      foresee(tomatoes, '2027-08-11', { plantings, problemLogs: [log] }).lastHarvest;
    expect(end(tomatoes, old)).toEqual(end(tomatoes));
  });

  it('says so when squashes were sown too late for any summer', () => {
    const { likelyFirst, basis } = foresee(
      grown('winter-squash', 'direct-sow', '2027-07-01'),
      '2027-07-03',
    );
    expect(likelyFirst).toBe('2027-10-15');
    expect(basis).toContainEqual({
      kind: 'text',
      text: 'It may not be ready before the first frost',
    });
  });

  it('never expects squashes after the first frost, and says that they may not make it', () => {
    const squash = grown('winter-squash', 'direct-sow', '2027-06-01');
    const now = foresee(squash, '2027-08-20', {
      outlook: { weather: weatherOf('2027-06-01', '2027-08-20', -2.5) },
    });
    expect(now.likelyFirst <= '2027-10-15').toBe(true);
    expect(now.firstHarvest.to <= '2027-10-15').toBe(true);
    expect(now.basis).toContainEqual({
      kind: 'text',
      text: 'It may not be ready before the first frost',
    });
  });
});

const blightOn = (plantingId: string, date: string): ProblemLog => ({
  id: 'log',
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  rev: 1,
  plantingId,
  date,
  title: 'Blight',
  severity: 2,
});
