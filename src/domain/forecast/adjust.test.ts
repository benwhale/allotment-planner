import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import { frost } from '../schedule/test-crops';
import { aBed } from '../tasks/test-plot';
import type {
  DateWindow,
  ISODate,
  PlanAdjustment,
  Planting,
  SeedPacket,
  TaskState,
} from '../types';
import { type AdjustRecords, planAdjustments } from './adjust';
import { type ForecastRecords, plotForecasts } from './plot';
import { grown, outlookOn, picked, recordsOf, saw, weatherOf } from './test-season';

interface Season extends Partial<ForecastRecords> {
  /** So much warmer or cooler than usual, from the start of the year. */
  byC?: number;
  seedPackets?: SeedPacket[];
  states?: TaskState[];
}

/** What is proposed on a day, on a plot with one bed unless it says otherwise. */
function proposals(today: ISODate, season: Season): PlanAdjustment[] {
  const { byC, seedPackets = [], states = [], ...over } = season;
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
    wished: [],
  };
  return planAdjustments({ records: everything, crops, all, frost, today }, states);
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
    expect(cropWith([])).toBe('beetroot');
    expect(cropWith([turnips])).toBe('turnip');
    expect(cropWith([{ ...turnips, finishedOn: '2027-06-01' }])).toBe('beetroot');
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
