import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import { list } from '../../test/drafting';
import { daysBetween } from '../dates';
import { localBedShape, overlapFraction } from '../geometry';
import { plantedItems } from '../grow-list';
import { frost } from '../schedule/test-crops';
import { fitPlants, spacingOf } from '../spacing';
import { type Drafted, suggestForBed } from '../suggest';
import { maskOf } from '../suggest/parts';
import { aBed } from '../tasks/test-plot';
import type {
  Bed,
  Crop,
  DateWindow,
  GrowItem,
  ISODate,
  PlanAdjustment,
  Planting,
  Rect,
  SeedPacket,
  TaskState,
} from '../types';
import { acceptance, givenUpWith } from './accept';
import { type AdjustRecords, type Plot, planAdjustments } from './adjust';
import { growInstead, whatFits } from './options';
import { type ForecastRecords, plotForecasts } from './plot';
import { grown, outlookOn, picked, recordsOf, saw, weatherOf } from './test-season';

interface Season extends Partial<ForecastRecords> {
  /** So much warmer or cooler than usual, from the start of the year. */
  byC?: number;
  seedPackets?: SeedPacket[];
  states?: TaskState[];
}

/** What is proposed on a day, on a plot with one bed unless it says otherwise. */
const proposals = (today: ISODate, season: Season): PlanAdjustment[] =>
  planAdjustments(plotOf(today, season), season.states ?? []);

function plotOf(today: ISODate, season: Season): Plot {
  const { byC, seedPackets = [], states: _, ...over } = season;
  const records = recordsOf({ beds: [aBed('1')], ...over });
  const weather = byC === undefined ? [] : weatherOf('2027-01-01', today, byC);
  const { plantings: all } = plotForecasts(records, outlookOn(today, { weather }));
  const { crops, crop, variety } = builtInCatalogue;
  const everything: AdjustRecords = {
    ...records,
    trees: [],
    plot: { northBearingDeg: 0 },
    areas: [],
    structures: [],
    amendments: [],
    crop,
    variety,
    seedPackets,
  };
  return { records: everything, crops, items: [], all, frost, today };
}

/** Put into its bed when somebody chose, and not when the plants are ready. */
const pinnedTo = (planting: Planting, plantOut: DateWindow): Planting => ({
  ...planting,
  plan: { ...planting.plan, plantOut },
  pinned: [{ stage: 'plantOut', sooner: 0, start: planting.plan.sowIndoors?.from as ISODate }],
});

const kinds = (all: readonly PlanAdjustment[]) => all.map(({ kind }) => kind);

const garlic = grown('garlic', 'autumn-sets', '2026-10-20');
/** On 4 July its leaves are still green, when it is usually lifted in the second half of June. */
const green = saw('garlic', '2027-07-04', { milestone: 'dying-back', notYet: true });
const leeks = pinnedTo(grown('leek', 'indoor-sow', '2027-05-01'), {
  from: '2027-07-12',
  to: '2027-07-19',
});

describe('a crop that runs late, with another to follow', () => {
  const late = { plantings: [garlic, leeks], observations: [green] };

  it('lets leeks wait in bigger pots', () => {
    const [best, ...others] = proposals('2027-07-05', late);
    expect(best).toMatchObject({
      kind: 'hold-and-pot-on',
      title: 'Pot on the leeks and plant them about Mon 19 Jul',
      about: 'garlic',
      changes: [{ plantingId: 'leek', stage: 'plantOut', from: '2027-07-19' }],
      jobs: [{ title: 'Pot on the leeks', due: '2027-07-05' }],
    });
    expect(best?.reasons.map(({ kind }) => kind)).toEqual([
      'drift',
      'observation',
      'follow-on',
      'hold-limit',
      'latest-date',
    ]);
    expect(kinds(others)).toEqual(['clear-early', 'swap-crop', 'green-manure']);
    for (const { alternativeTo } of others) expect(alternativeTo).toBe(best?.key);
  });

  it('never lets courgettes wait in their pots, and ranks what else there is', () => {
    const spinach = grown('spinach', 'direct-sow', '2027-03-20');
    const courgettes = pinnedTo(grown('courgette', 'indoor-sow', '2027-05-01'), {
      from: '2027-06-10',
      to: '2027-06-16',
    });
    const season = {
      plantings: [spinach, courgettes],
      observations: [saw('spinach', '2027-05-31', { readiness: 'not-yet' as const })],
      byC: -3,
    };
    const inOneBed = proposals('2027-05-31', season);
    expect(kinds(inOneBed)).not.toContain('hold-and-pot-on');
    expect(kinds(inOneBed)).toEqual(['swap-crop', 'swap-crop', 'swap-crop', 'green-manure']);

    const [best] = proposals('2027-05-31', { ...season, beds: [aBed('1'), aBed('2')] });
    expect(best).toMatchObject({
      kind: 'move-bed',
      title: 'Put the courgettes in Bed 2',
      moves: [{ plantingId: 'courgette', bedId: '2' }],
    });
  });

  it('changes to crops that still fit when the one to follow has missed its last date', () => {
    const carrots = grown('carrot', 'direct-sow', '2027-07-10', { actual: {} });
    const unripe = saw('garlic', '2027-07-07', { milestone: 'dying-back', notYet: true });
    const all = proposals('2027-07-08', { plantings: [garlic, carrots], observations: [unripe] });
    expect(kinds(all)).not.toContain('shift-follow-on');
    const swap = all.find(({ kind }) => kind === 'swap-crop');
    expect(swap).toMatchObject({ drops: ['carrot'], create: [{ bedId: '1' }] });
    const start = swap?.create?.[0]?.window?.from as ISODate;
    expect(start >= '2027-07-08').toBe(true);
  });

  it('sows later what can still be sown later', () => {
    const beans = grown('dwarf-french-bean', 'direct-sow', '2027-06-25');
    const next = grown('garlic', 'autumn-sets', '2027-10-01', { actual: {} });
    const harvests = [picked(beans.id, '2027-09-12'), picked(beans.id, '2027-09-22')];
    const all = proposals('2027-09-25', { plantings: [beans, next], harvests });
    expect(kinds(all).slice(0, 2)).toEqual(['shift-follow-on', 'part-clear']);
    expect(all[0]).toMatchObject({
      title: 'Plant the garlic about Sat 9 Oct',
      changes: [{ plantingId: 'garlic', stage: 'plantOut', from: '2027-10-09' }],
    });
    // Half of the bed now, and the other half when the beans are over.
    expect(all[1]).toMatchObject({
      changes: [{ plantingId: 'garlic', stage: 'plantOut', from: '2027-10-01' }],
    });
  });

  it('counts a delay once when the planned day for clearing has passed', () => {
    const due = pinnedTo(leeks, { from: '2027-07-05', to: '2027-07-12' });
    const observations = [saw('garlic', '2027-07-18', { readiness: 'nearly' as const })];
    const [best] = proposals('2027-07-19', { plantings: [garlic, due], observations });
    expect(best?.kind).toBe('hold-and-pot-on');
    const day = best?.changes[0]?.from as ISODate;
    // The garlic itself is expected out between 20 and 28 July.
    expect(day >= '2027-07-20' && day <= '2027-08-03').toBe(true);
    expect(best?.reasons).toContainEqual({ kind: 'follow-on', cropId: 'leek', date: '2027-07-05' });
  });

  it('comes to the same day for as long as nothing new is known', () => {
    const due = pinnedTo(leeks, { from: '2027-07-05', to: '2027-07-12' });
    const season = { plantings: [garlic, due], observations: [green] };
    const keys = ['2027-07-05', '2027-07-08', '2027-07-11'].map(
      (today) => proposals(today, season)[0]?.key,
    );
    expect(new Set(keys).size).toBe(1);
  });

  it('puts what there is seed of first', () => {
    const turnips = { id: 'packet', cropId: 'turnip', unit: 'seeds' } as SeedPacket;
    const cropWith = (seedPackets: SeedPacket[]) =>
      proposals('2027-07-05', { ...late, seedPackets }).find(({ kind }) => kind === 'swap-crop')
        ?.create?.[0]?.cropId;
    expect(cropWith([])).not.toBe('turnip');
    expect(cropWith([turnips])).toBe('turnip');
    expect(cropWith([{ ...turnips, finishedOn: '2027-06-01' }])).toBe(cropWith([]));
  });

  it('says nothing for a few days, or before somebody has looked', () => {
    const later = pinnedTo(leeks, { from: '2027-07-15', to: '2027-07-22' });
    expect(proposals('2027-07-05', { ...late, plantings: [garlic, later] })).toEqual([]);
    // Nobody has said what the garlic is doing, so the first thing is to ask.
    expect(proposals('2027-07-05', { plantings: [garlic, leeks] })).toEqual([]);
  });

  it('is quiet once it is turned down, until things have changed by another week', () => {
    const [best] = proposals('2027-07-05', late);
    const turnedDown = (taskKey: string): TaskState =>
      ({ taskKey, plotId: 'plot', state: 'dismissed', id: taskKey }) as unknown as TaskState;
    const key = best?.key as string;
    expect(key).toBe('garlic:adjust:leek:11');
    expect(proposals('2027-07-05', { ...late, states: [turnedDown(key)] })).toEqual([]);
    const nearly = key.replace(/11$/, '6');
    expect(proposals('2027-07-05', { ...late, states: [turnedDown(nearly)] })).toEqual([]);
    const weekAgo = key.replace(/11$/, '4');
    expect(proposals('2027-07-05', { ...late, states: [turnedDown(weekAgo)] })).not.toEqual([]);
  });
});

describe('ground that comes free early', () => {
  it('plants out sooner what is waiting in pots', () => {
    const peas = grown('pea', 'direct-sow', '2027-03-20');
    const waiting = pinnedTo(grown('leek', 'indoor-sow', '2027-04-05'), {
      from: '2027-07-18',
      to: '2027-07-25',
    });
    const [best] = proposals('2027-06-12', {
      plantings: [peas, waiting],
      harvests: [picked('pea', '2027-05-28'), picked('pea', '2027-06-10')],
      byC: 2,
    });
    expect(best).toMatchObject({
      kind: 'bring-forward',
      title: 'Plant the leeks about Sat 19 Jun',
      changes: [{ plantingId: 'leek', stage: 'plantOut', from: '2027-06-19' }],
    });
    expect(best?.reasons).toContainEqual({
      kind: 'free-ground',
      from: '2027-06-19',
      to: '2027-07-18',
    });
  });

  const lifted = grown('potato-first-early', 'tubers', '2027-03-25', {
    actual: { plantOut: '2027-03-25', lastHarvest: '2027-06-18', clear: '2027-06-18' },
  });

  it('fits in something quick when the next crop cannot come sooner', () => {
    const cabbages = grown('spring-cabbage', 'indoor-sow', '2027-07-25', { actual: {} });
    const all = proposals('2027-06-20', { plantings: [lifted, cabbages] });
    expect(kinds(all)).toEqual(['catch-crop', 'catch-crop']);
    expect(all[0]?.title).toBe('Fit in some radishes first');
  });

  it('says what would grow there when nothing is planned, and stops when something is', () => {
    const [best] = proposals('2027-06-20', { plantings: [lifted] });
    expect(best).toMatchObject({ kind: 'catch-crop', title: 'Grow some beetroot there' });
    const beans = grown('dwarf-french-bean', 'direct-sow', '2027-06-20', { createdAt: 5 });
    expect(proposals('2027-06-20', { plantings: [lifted, beans] })).toEqual([]);
    // Beans in the other half of the bed are not in the way of anything.
    const [left, right] = [0, 150].map((x) => ({ type: 'rect' as const, x, y: 0, w: 150, h: 120 }));
    const halves = [
      { ...lifted, region: left },
      { ...beans, region: right },
    ];
    expect(kinds(proposals('2027-06-20', { plantings: halves }))[0]).toBe('catch-crop');
    expect(proposals('2027-08-01', { plantings: [lifted] })).toEqual([]);
  });
});

describe('what is proposed for ground that is free', () => {
  it('is what the page of the bed suggests first', () => {
    const today = '2027-07-14';
    const half = { type: 'rect', x: 150, y: 0, w: 150, h: 120 } as const;
    const tomatoes = grown('tomato', 'indoor-sow', '2027-03-25', {
      region: half,
      failed: true,
      actual: { sowIndoors: '2027-03-25', plantOut: '2027-06-01', clear: today },
    });
    const beans = grown('dwarf-french-bean', 'direct-sow', '2027-07-01', {
      region: { ...half, x: 0 },
    });
    const plot = plotOf(today, { plantings: [tomatoes, beans] });
    const [best] = planAdjustments(plot, []);
    const input = { ...plot, packets: plot.records.seedPackets };
    const own = suggestForBed('1', today, input, 3, { region: half });
    expect(own?.gap.ground).toMatchObject({ x: 150, w: 150 });
    expect(best?.kind).toBe('catch-crop');
    expect(best?.create?.[0]?.cropId).toBe(own?.suggestions[0]?.cropId);
    expect(best?.create?.[0]?.window).toEqual(own?.suggestions[0]?.window);
  });

  /** Tomatoes that failed on their half of the bed, beside whatever else is there. */
  const half: Rect = { type: 'rect', x: 150, y: 0, w: 150, h: 120 };
  const failedOn = (region: Rect | undefined, day: ISODate) =>
    grown('tomato', 'indoor-sow', '2027-03-25', {
      ...(region && { region }),
      failed: true,
      actual: { sowIndoors: '2027-03-25', plantOut: '2027-06-01', clear: day },
    });
  const fitsOn = (today: ISODate, of: Planting, others: Planting[], drafted?: Drafted) =>
    whatFits(
      { of, from: today, gone: [of.id] },
      { ...plotOf(today, { plantings: [of, ...others] }), ...(drafted && { drafted }) },
    );

  it('goes into the ground within weeks, and not when the bed is free again next year', () => {
    for (const today of ['2027-06-20', '2027-07-14', '2027-09-10', '2027-11-20'] as const) {
      for (const { crop } of fitsOn(today, failedOn(undefined, today), [])) {
        const { plantOut, sowDirect } = crop.dated.plan;
        const inGround = (plantOut ?? sowDirect)?.from as ISODate;
        expect(daysBetween(today, inGround), crop.cropId).toBeLessThanOrEqual(28);
      }
    }
    expect(fitsOn('2027-07-14', failedOn(undefined, '2027-07-14'), []).length).toBeGreaterThan(0);
  });

  it('is nothing when something else has the ground already', () => {
    const today = '2027-07-14';
    const beans = grown('dwarf-french-bean', 'direct-sow', '2027-07-01');
    expect(fitsOn(today, failedOn(undefined, today), [beans])).toEqual([]);
  });

  it('gets only the ground that is free, beside what grows there', () => {
    const today = '2027-07-14';
    const beans = grown('dwarf-french-bean', 'direct-sow', '2027-07-01', {
      region: { ...half, x: 0, w: 120 },
    });
    // It had all of the bed, or a part that something else has reached into since.
    for (const region of [undefined, { ...half, x: 90, w: 210 }]) {
      const fits = fitsOn(today, failedOn(region, today), [beans]);
      expect(fits.length).toBeGreaterThan(0);
      for (const fit of fits) {
        expect(fit.region && overlapFraction(fit.region, beans.region as Rect)).toBe(0);
      }
    }
  });

  it('keeps clear of a draft that nobody has used yet', () => {
    const today = '2027-07-14';
    const failed = failedOn(undefined, today);
    const kale = grown('kale', 'indoor-sow', '2027-06-01');
    const { crop, variety } = builtInCatalogue;
    const region: Rect = { ...half, x: 0 };
    const about = { crop: crop('kale') as Crop, variety: variety('kale', undefined) };
    const drafted: Drafted = new Map([
      [
        '1',
        [
          {
            ...about,
            plantingId: kale.id,
            row: { ...kale, region },
            group: about.crop.rotationGroup,
            from: today,
            until: '2028-03-01',
            mask: maskOf({ ...region, w: 300 }, region),
            region,
            isDrafted: true,
          },
        ],
      ],
    ]);
    const fits = fitsOn(today, failed, [], drafted);
    expect(fits.length).toBeGreaterThan(0);
    for (const fit of fits) {
      expect(fit.region && overlapFraction(fit.region, region)).toBe(0);
    }
    const [plan] = planAdjustments({ ...plotOf(today, { plantings: [failed] }), drafted }, []);
    const there = plan?.create?.[0]?.region;
    expect(there && overlapFraction(there, region)).toBe(0);
  });
});

describe('seed that did not come up', () => {
  const bare = (date: ISODate) =>
    saw('carrot', date, { milestone: 'germinated' as const, notYet: true });

  it('is sown again while that is still worth it, with the last date', () => {
    const carrots = grown('carrot', 'direct-sow', '2027-04-10', { plantCount: 80 });
    const all = proposals('2027-05-20', {
      plantings: [carrots],
      observations: [bare('2027-05-19')],
    });
    expect(all[0]).toMatchObject({
      kind: 'resow',
      title: 'Sow the carrots again',
      drops: ['carrot'],
      create: [{ cropId: 'carrot', like: 'carrot', window: { from: '2027-05-20' } }],
      reasons: [
        { kind: 'no-show', sown: '2027-04-10' },
        { kind: 'latest-date', cropId: 'carrot', date: '2027-07-15', stage: 'sow' },
      ],
    });
    expect(kinds(all).slice(1)).toEqual(['swap-crop', 'swap-crop']);
  });

  it('makes way for something else when it is too late', () => {
    const carrots = grown('carrot', 'direct-sow', '2027-07-01');
    const all = proposals('2027-08-10', {
      plantings: [carrots],
      observations: [bare('2027-08-10')],
    });
    expect(kinds(all)).toEqual(['swap-crop', 'swap-crop']);
  });

  it('is given its time, and longer while the soil is cold', () => {
    const carrots = grown('carrot', 'direct-sow', '2027-04-10');
    const looked = { plantings: [carrots], observations: [bare('2027-05-01')] };
    expect(proposals('2027-05-01', looked)).toEqual([]);
  });
});

describe('sowings that follow each other', () => {
  const batch = (n: number, start: ISODate, over: Partial<Planting> = {}) =>
    grown('dwarf-french-bean', 'direct-sow', start, {
      id: `beans-${n}`,
      bedId: `${n}`,
      successionGroupId: 'beans',
      successionIndex: n - 1,
      ...over,
    });
  const plantings = [
    batch(1, '2027-05-10'),
    batch(2, '2027-06-12', { actual: {} }),
    batch(3, '2027-06-28', { actual: {} }),
  ];
  const beds = ['1', '2', '3'].map((id) => aBed(id));

  it('all move along by as much when the first one is late', () => {
    const notYet = saw('beans-1', '2027-06-04', { milestone: 'first-flower', notYet: true });
    const all = proposals('2027-06-05', { plantings, beds, observations: [notYet], byC: -3 });
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({
      kind: 'delay-sowing',
      title: 'Sow the next dwarf French beans about Sat 19 Jun',
      changes: [
        { plantingId: 'beans-2', stage: 'sowDirect', from: '2027-06-19' },
        { plantingId: 'beans-3', stage: 'sowDirect', from: '2027-07-05' },
      ],
    });
  });

  const notYet = (date: ISODate) =>
    saw('beans-1', date, { milestone: 'first-flower' as const, notYet: true });

  it('stay as far apart when the last one has to be left out', () => {
    const late = [batch(1, '2027-05-10'), plantings[1], batch(3, '2027-07-05', { actual: {} })];
    const [best] = proposals('2027-06-05', {
      plantings: late as Planting[],
      beds,
      observations: [notYet('2027-06-04')],
      byC: -3,
    });
    expect(best?.changes.map(({ plantingId }) => plantingId)).toEqual(['beans-2']);
    expect(best?.drops).toEqual(['beans-3']);
  });

  it('move by what is left before today, or not at all, when the first one is early', () => {
    const soon = [
      batch(1, '2027-04-20'),
      batch(2, '2027-05-22', { actual: {} }),
      batch(3, '2027-06-05', { actual: {} }),
    ];
    const seen = saw('beans-1', '2027-05-19', { milestone: 'first-flower' });
    const all = proposals('2027-05-20', { plantings: soon, beds, observations: [seen] });
    expect(kinds(all)).not.toContain('bring-forward');
  });

  it('take the place of one that has not come up', () => {
    const bare = saw('beans-1', '2027-06-04', { milestone: 'germinated', notYet: true });
    const all = proposals('2027-06-05', { plantings, beds, observations: [bare] });
    expect(kinds(all)).toEqual(['swap-crop', 'swap-crop']);
  });

  it('stay as they are while everything goes to plan', () => {
    expect(proposals('2027-06-05', { plantings, beds, byC: 0 })).toEqual([]);
  });
});

describe('accepting a change to the plan', () => {
  const plotOn = (today: ISODate, plantings: Planting[]) => ({
    all: plotForecasts(recordsOf({ plantings }), outlookOn(today)).plantings,
    frost,
    today,
    records: { ...builtInCatalogue, beds: recordsOf({}).beds },
  });
  const late = { plantings: [garlic, leeks], observations: [green] };

  it('moves the date, and has it stay there', () => {
    const [best] = proposals('2027-07-05', late);
    const { changed, removed, added, jobs } = acceptance(
      best as PlanAdjustment,
      plotOn('2027-07-05', late.plantings),
    );
    expect(changed).toHaveLength(1);
    expect(changed[0]).toMatchObject({
      id: 'leek',
      fields: { plan: { plantOut: { from: '2027-07-19' } }, pinned: [{ stage: 'plantOut' }] },
    });
    expect([removed, added]).toEqual([[], []]);
    expect(jobs).toEqual([{ title: 'Pot on the leeks', due: '2027-07-05', bedId: '1' }]);
  });

  it('gives up what was only planned to grow among it, and leaves what grows there', () => {
    const host = grown('sweetcorn', 'indoor-sow', '2027-05-01', { actual: {} });
    const guest = { ...grown('climbing-french-bean', 'direct-sow', '2027-06-01'), hostId: host.id };
    const drop = { bedId: '1', changes: [], drops: [host.id], reasons: [] };
    const change = { ...drop, key: 'k', about: host.id, kind: 'swap-crop', title: 't' } as const;
    const plan = (actual: Planting['actual']) => plotOn('2027-05-10', [host, { ...guest, actual }]);
    expect(acceptance(change, plan({})).removed).toEqual([host.id, guest.id]);
    expect(givenUpWith(change, plan({}).all).map(({ id }) => id)).toEqual([guest.cropId]);
    const { removed, changed } = acceptance(change, plan({ sowDirect: '2027-05-08' }));
    expect(removed).toEqual([host.id]);
    expect(changed).toEqual([{ id: guest.id, fields: { hostId: undefined } }]);
  });

  it('keeps what grows among a crop that is sown again', () => {
    const corn = grown('sweetcorn', 'direct-sow', '2027-05-10');
    const beans = { ...grown('climbing-french-bean', 'direct-sow', '2027-06-12'), hostId: corn.id };
    const bare = saw(corn.id, '2027-06-05', { milestone: 'germinated', notYet: true });
    for (const actual of [{}, { sowDirect: '2027-06-01' }]) {
      const plantings = [corn, { ...beans, actual }];
      const [best] = proposals('2027-06-05', { plantings, observations: [bare] });
      expect(best?.kind).toBe('resow');
      const plot = plotOn('2027-06-05', plantings);
      expect(givenUpWith(best as PlanAdjustment, plot.all)).toEqual([]);
      const { changed, removed, added } = acceptance(best as PlanAdjustment, plot);
      expect(removed).toEqual([]);
      expect(changed).toMatchObject([
        { id: corn.id, fields: { failed: true, actual: { clear: '2027-06-05' } } },
      ]);
      expect(added).toMatchObject([{ cropId: 'sweetcorn', guests: [beans.id] }]);
    }
  });

  it('does not say of seedlings that give way to something else that they never came up', () => {
    const inSeedbed = { ...leeks, methodId: 'direct-sow', actual: { sowDirect: '2027-04-10' } };
    const plantings = [garlic, { ...inSeedbed } as Planting];
    const drops = proposals('2027-07-05', { plantings, observations: [green] }).filter((one) =>
      one.drops?.includes(leeks.id),
    );
    expect(drops.length).toBeGreaterThan(0);
    for (const one of drops) {
      const { changed } = acceptance(one, plotOn('2027-07-05', plantings));
      expect(changed).toEqual([{ id: leeks.id, fields: { failed: true } }]);
    }
  });

  it('keeps what was sown on record as failed, and sows the same again', () => {
    const carrots = grown('carrot', 'direct-sow', '2027-05-01', { plantCount: 80 });
    const bare = saw('carrot', '2027-06-10', { milestone: 'germinated', notYet: true });
    const [best] = proposals('2027-06-10', { plantings: [carrots], observations: [bare] });
    expect(best?.kind).toBe('resow');
    const { changed, removed, added } = acceptance(
      best as PlanAdjustment,
      plotOn('2027-06-10', [carrots]),
    );
    // Its ground is free from now on, and nobody has to say why.
    expect(changed).toMatchObject([
      {
        id: 'carrot',
        fields: {
          failed: true,
          failedWhy: { cause: 'no-show' },
          actual: { sowDirect: '2027-05-01', clear: '2027-06-10' },
        },
      },
    ]);
    expect(removed).toEqual([]);
    expect(added).toMatchObject([
      {
        cropId: 'carrot',
        bedId: '1',
        plantCount: 80,
        actual: {},
        seasonYear: 2027,
        plan: { sowDirect: { from: '2027-06-10' } },
      },
    ]);
  });

  it('takes a plan off the plan, and sets out what takes its place', () => {
    const instead: PlanAdjustment = {
      key: 'x',
      kind: 'swap-crop',
      title: 'Grow beetroot there instead',
      about: 'garlic',
      bedId: '1',
      changes: [],
      drops: ['leek'],
      create: [
        {
          cropId: 'beetroot',
          methodId: 'direct-sow',
          bedId: '1',
          window: { from: '2027-07-06', to: '2027-07-12' },
        },
      ],
      reasons: [],
    };
    const planned = { ...leeks, actual: {} };
    const { removed, added } = acceptance(instead, plotOn('2027-07-05', [garlic, planned]));
    expect(removed).toEqual(['leek']);
    expect(added[0]?.plan.sowDirect?.from).toBe('2027-07-06');
    expect(added[0]?.plantCount).toBeGreaterThan(0);
  });

  it('is the crop from the grow list, with its variety and its packet', () => {
    const today = '2027-06-20';
    const failed = grown('tomato', 'indoor-sow', '2027-03-25', {
      failed: true,
      actual: { sowIndoors: '2027-03-25', plantOut: '2027-06-01', clear: today },
    });
    const ofLibrary = { varietyId: 'boltardy' };
    for (const named of [ofLibrary, { varietyName: 'From Dad' }]) {
      const items = list(['beetroot', { mustHave: true, ...named }]);
      const packet = {
        ...{
          id: 'packet',
          cropId: 'beetroot',
          unit: 'seeds',
          packedYear: 2026,
          varietyName: 'Boltardy',
        },
        ...named,
      } as SeedPacket;
      const plot = { ...plotOf(today, { plantings: [failed], seedPackets: [packet] }), items };
      const proposal = planAdjustments(plot, []).find(
        ({ create }) => create?.[0]?.cropId === 'beetroot',
      );
      const [beetroot] = acceptance(proposal as PlanAdjustment, plot).added;
      expect(beetroot).toMatchObject({
        cropId: 'beetroot',
        growItemId: items[0]?.id,
        seedPacketId: 'packet',
        ...named,
      });
      expect(beetroot?.varietyName).toBeTruthy();
      expect(plantedItems(beetroot ? [beetroot] : [])).toEqual(new Set([items[0]?.id]));
      // It is off the list then, and not proposed once more.
      const after = {
        ...plot,
        records: {
          ...plot.records,
          plantings: [failed, { ...beetroot, id: 'beetroot' } as Planting],
        },
      };
      const again = whatFits({ of: failed, from: today, gone: [failed.id] }, after);
      expect(again.map(({ crop }) => crop.item?.id)).not.toContain(items[0]?.id);
    }
  });

  describe('from the grow list', () => {
    const failedOn = (day: ISODate) =>
      grown('tomato', 'indoor-sow', '2027-03-25', {
        failed: true,
        actual: { sowIndoors: '2027-03-25', plantOut: '2027-06-01', clear: day },
      });
    /** What accepting it would add, when a crop is proposed in some way. */
    const addedFor = (
      cropId: string,
      over: Partial<GrowItem> = {},
      seed: Partial<SeedPacket>[] = [],
      {
        today,
        beds = [aBed('1')],
        isWay = () => true,
      }: { today: ISODate; beds?: Bed[]; isWay?: (way: string) => boolean } = {
        today: '2027-06-20',
      },
    ) => {
      const failed = failedOn(today);
      const seedPackets = seed.map(
        (one) => ({ id: 'packet', cropId, unit: 'seeds', packedYear: 2026, ...one }) as SeedPacket,
      );
      const plot = {
        ...plotOf(today, { beds, plantings: [failed], seedPackets }),
        items: list([cropId, { mustHave: true, ...over }]),
      };
      const fits = whatFits({ of: failed, from: today, gone: [failed.id] }, plot).find(
        ({ crop }) => crop.cropId === cropId && isWay(crop.methodId),
      );
      if (!fits) throw new Error(`${cropId} should fit`);
      const option = growInstead(fits, failed, plot, { drops: [failed.id] });
      const proposal = { ...option, key: 'x', about: failed.id } as PlanAdjustment;
      return { ...acceptance(proposal, plot), proposal };
    };

    it('has the number of plants and the repeat sowings that the list asks for', () => {
      const { added, isSeries, proposal } = addedFor('beetroot', { plants: 10, succession: true });
      expect(added.length).toBeGreaterThan(1);
      expect(isSeries).toBe(true);
      expect(added.map(({ plantCount }) => plantCount)).toEqual(added.map(() => 10));
      expect(new Set(added.map(({ growItemId }) => growItemId)).size).toBe(1);
      const starts = added.map(({ plan }) => plan.sowDirect?.from as ISODate);
      expect(starts).toEqual([...new Set(starts)].sort());
      const [one, two] = added.map(({ region }) => region as Rect);
      expect(overlapFraction(one as Rect, two as Rect)).toBe(0);
      expect(JSON.stringify(proposal.reasons)).toContain(`Sown ${added.length} times`);
      const single = addedFor('beetroot', { plants: 10 });
      expect([single.added.length, single.isSeries]).toEqual([1, undefined]);
      expect(single.added[0]?.plantCount).toBe(10);
    });

    it('has room for the plants that it says, the way that its rows run', () => {
      const { crop } = builtInCatalogue;
      const tall = { type: 'rect', x: 0, y: 0, w: 120, h: 300 } as const;
      for (const cropId of ['turnip', 'beetroot', 'kohlrabi', 'carrot']) {
        for (const shape of [undefined, tall]) {
          for (const over of [{ plants: 10 }, { plants: 10, succession: true }]) {
            const beds = [{ ...aBed('1'), ...(shape && { shape }) }];
            const { added } = addedFor(cropId, over, [], { today: '2027-06-20', beds });
            for (const { region, layout, plantCount = 0, rowDirectionDeg } of added) {
              const ground = region ?? localBedShape((beds[0] as Bed).shape);
              const turned = rowDirectionDeg === undefined ? {} : { rowDirectionDeg };
              const fit = fitPlants(ground, spacingOf(crop(cropId) as Crop), layout, turned);
              if (fit.pattern === 'scatter') continue;
              expect(plantCount, cropId).toBeGreaterThan(0);
              expect(fit.capacity, cropId).toBeGreaterThanOrEqual(plantCount);
            }
          }
        }
      }
    });

    it('stands as far apart as its variety does', () => {
      const [big] = addedFor('kohlrabi', { varietyId: 'superschmelz', plants: 500 }).added;
      const [usual] = addedFor('kohlrabi', { plants: 500 }).added;
      expect(big?.plantCount).toBeGreaterThan(0);
      expect(big?.plantCount).toBeLessThan((usual?.plantCount ?? 0) / 2);
    });

    it('is of the variety on a packet only when it is started from that', () => {
      const sown = addedFor('beetroot', {}, [{ varietyId: 'boltardy' }]).added[0];
      expect(sown).toMatchObject({ varietyId: 'boltardy', seedPacketId: 'packet' });
      const own = addedFor('beetroot', {}, [{ varietyName: 'Grandad Red' }]).added[0];
      expect(own).toMatchObject({ varietyName: 'Grandad Red', seedPacketId: 'packet' });
      const kale = addedFor('kale', {}, [{ varietyId: 'red-russian' }], {
        today: '2027-07-14',
        isWay: (way) => way === 'plants',
      });
      expect(kale.added[0]?.methodId).toBe('plants');
      for (const field of ['varietyId', 'varietyName', 'seedPacketId'])
        expect(kale.added[0]).not.toHaveProperty(field);
    });
  });

  it('takes what grows among a crop along to another bed', () => {
    const corn = grown('sweetcorn', 'indoor-sow', '2027-04-25');
    const beans = grown('climbing-french-bean', 'direct-sow', '2027-06-01', {
      hostId: 'sweetcorn',
    });
    const move: PlanAdjustment = {
      key: 'x',
      kind: 'move-bed',
      title: 'Put the sweetcorn in Bed 2',
      about: 'garlic',
      bedId: '2',
      changes: [],
      moves: [{ plantingId: 'sweetcorn', bedId: '2' }],
      reasons: [],
    };
    const { changed } = acceptance(move, plotOn('2027-05-20', [corn, beans]));
    expect(changed.map(({ id, fields }) => [id, fields.bedId])).toEqual([
      ['sweetcorn', '2'],
      ['climbing-french-bean', '2'],
    ]);
  });
});
