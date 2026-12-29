import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import { expectationOf, groundPeriod } from '../schedule';
import { aPlanting, apple, leek, strawberry, tomato } from '../schedule/test-crops';
import type { Bed, Crop, ISODate, Planting } from '../types';
import { groundSpell } from '../water/crop-demand';
import { likelyDay } from './agenda';
import { askWhatMadeWay, latestPicking, placePlantings, plotTasks } from './gather';
import { aBed, aHarvest, aRow, aTree, forecast, library, outlook, records } from './test-plot';

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };

describe('plotTasks', () => {
  it('gathers the jobs of plantings, trees and soil with the user’s own', () => {
    const plot = records({
      plantings: [aRow(aPlanting(leek, { bedId: '1' }))],
      trees: [aTree('t1'), aTree('t2', { cropId: 'fig' })],
      customTasks: [{ ...meta, id: 'c1', title: 'Strim the path', due: '2027-05-20' }],
    });
    const tasks = plotTasks(plot, outlook({ today: '2026-11-20' }));
    const kinds = new Set(tasks.map((t) => t.kind));
    expect([...kinds].sort()).toEqual(
      expect.arrayContaining(['condition', 'custom', 'plant-out', 'sow-indoors', 'tree-care']),
    );
    expect(tasks.filter((t) => t.treeId).every((t) => t.treeId === 't1')).toBe(true);
  });

  it('leaves out plantings whose crop the library has lost', () => {
    const lost = aRow({ ...aPlanting(leek), cropId: 'gone' });
    const plot = records({ beds: [], plantings: [lost] });
    expect(plotTasks(plot, outlook({ today: '2027-03-01' }))).toEqual([]);
  });

  it('takes the cover of the bed into account', () => {
    const due = (cover: 'open' | 'polytunnel') => {
      const plantings = [
        aRow(aPlanting(tomato, { bedId: '1', actual: { sowIndoors: '2027-03-22' } })),
      ];
      const plot = records({ beds: [aBed('1', { cover })], plantings });
      const cold = forecast('2027-05-24', { '2027-05-25': 1 });
      const tasks = plotTasks(plot, outlook({ today: '2027-05-24', weather: cold }));
      return tasks.find((t) => t.action && 'stage' in t.action && t.action.stage === 'plantOut')
        ?.kind;
    };
    expect(due('open')).toBe('wait');
    expect(due('polytunnel')).toBe('plant-out');
  });
});

describe('a job to cover a crop', () => {
  const kale = builtInCatalogue.crop('kale') as Crop;
  const coverJobs = (over: Partial<Planting>, cover: Bed['cover'] = 'open') => {
    const planting = aRow(
      aPlanting(kale, { id: 'kale', bedId: '1', actual: { plantOut: '2027-06-01' }, ...over }),
    );
    return plotTasks(
      records({ beds: [aBed('1', { cover })], plantings: [planting] }),
      outlook({ today: '2027-06-02', library: builtInCatalogue }),
    ).filter(({ kind }) => kind === 'protect');
  };

  it('covers the bed when the crop has it to itself', () => {
    const jobs = coverJobs({});
    expect(jobs.length).toBeGreaterThan(0);
    for (const { key, action } of jobs) {
      const [, how] = key.split(':protect:');
      expect(action).toEqual(
        ['fleece', 'mesh', 'cloche'].includes(how as string) ? { cover: how } : undefined,
      );
    }
  });

  it('still swaps one kind of net for another', () => {
    const crop = builtInCatalogue.crop('potato-first-early') as Crop;
    const planting = aRow(
      aPlanting(crop, { bedId: '1', methodId: 'tubers', actual: { plantOut: '2027-03-25' } }),
    );
    const jobs = plotTasks(
      records({ beds: [aBed('1', { cover: 'mesh' })], plantings: [planting] }),
      outlook({ today: '2027-03-26', library: builtInCatalogue }),
    );
    expect(jobs.map(({ action }) => action)).toContainEqual({ cover: 'fleece' });
  });

  it('leaves a tunnel or a frame what it is', () => {
    for (const cover of ['polytunnel', 'greenhouse', 'coldframe', 'cloche'] as const) {
      const jobs = coverJobs({}, cover);
      expect(jobs.map(({ action }) => action)).toEqual(jobs.map(() => undefined));
    }
  });

  it('does not when it has only a part of it', () => {
    const part = coverJobs({ region: { type: 'rect', x: 0, y: 0, w: 120, h: 120 } });
    expect(part.map(({ action }) => action)).toEqual(part.map(() => undefined));
  });
});

describe('crops that share their ground', () => {
  const row = (cropId: string, over: Partial<Planting>) => {
    const crop = builtInCatalogue.crop(cropId) as Crop;
    return aRow(aPlanting(crop, { id: cropId, bedId: '1', ...over }));
  };
  const corn = row('sweetcorn', { methodId: 'indoor-sow', actual: { plantOut: '2027-06-01' } });
  const beans = row('runner-bean', {
    methodId: 'direct-sow',
    plan: { sowDirect: { from: '2027-06-02', to: '2027-06-16' } },
    hostId: 'sweetcorn',
  });
  const jobsFor = (plantings: Planting[]) =>
    plotTasks(
      records({ plantings }),
      outlook({ today: '2027-06-03', library: builtInCatalogue }),
    ).filter((task) => task.plantingId === beans.id);
  const titles = (plantings: Planting[]) => jobsFor(plantings).map(({ title }) => title);

  it('wait for the one that they climb, and need no canes', () => {
    const [first] = jobsFor([corn, beans]);
    expect(first).toMatchObject({ kind: 'wait', reasons: [{ kind: 'sharing', fact: 'too-soon' }] });
    expect(titles([corn, beans])).not.toContainEqual(expect.stringMatching(/canes/i));
  });

  it('have as many canes as there are plants where they stand', () => {
    const upFor = (over: Partial<Planting>, others: Planting[] = []) =>
      jobsFor([{ ...beans, hostId: undefined, ...over }, ...others]).find(({ key }) =>
        key.includes(':support:'),
      );
    const half = { region: { type: 'rect', x: 0, y: 0, w: 150, h: 120 } } as const;
    expect(upFor(half)).toMatchObject({
      title: 'Put up a double row of canes',
      reasons: [
        { kind: 'text', text: '14 canes of 2.4 m, and 1 more to lie along the top.' },
        { kind: 'text', text: expect.stringMatching(/^Canes 15 to 30 cm apart/) },
      ],
    });
    // What the crop's file says is about the usual one.
    expect(upFor({ ...half, support: 'wigwam' })).toMatchObject({
      title: 'Put up a wigwam',
      reasons: [{ kind: 'text', text: '9 canes of 2.4 m, tied together at the top.' }],
    });
    expect(upFor({ region: undefined, support: 'wigwam' })?.title).toBe('Put up 2 wigwams');
    expect(upFor({ ...half, support: 'existing' })).toBeUndefined();
    // Nobody knows yet how many go where, but the job is there.
    expect(upFor({ bedId: null })?.reasons).toHaveLength(1);
  });

  it.each([
    ['stands elsewhere', { bedId: '2' }],
    ['failed', { failed: true }],
    ['was cleared', { actual: { ...corn.actual, clear: '2027-06-02' } }],
  ])('are on their own again when that one %s', (_, over) => {
    const apart = [{ ...corn, ...over }, beans];
    expect(jobsFor(apart).map(({ kind }) => kind)).toContain('sow-direct');
    expect(titles(apart)).toContainEqual(expect.stringMatching(/canes/i));
  });
});

describe('chard in winter', () => {
  const chard: Planting = {
    ...aRow(
      aPlanting(builtInCatalogue.crop('chard') as Crop, {
        bedId: '1',
        methodId: 'direct-sow',
        plan: {},
        actual: { sowDirect: '2027-05-01', firstHarvest: '2027-07-15' },
      }),
    ),
    id: 'chard',
  };
  const jobs = (today: string, others: Planting[] = []) =>
    plotTasks(
      records({ plantings: [chard, ...others] }),
      outlook({ today, library: builtInCatalogue }),
    ).filter(({ plantingId }) => plantingId === 'chard');
  const clearing = (all: ReturnType<typeof jobs>) => all.find(({ kind }) => kind === 'clear');

  it('is left to crop again in spring, and cleared when it runs to seed', () => {
    expect(clearing(jobs('2027-12-25'))?.window).toEqual({ from: '2028-05-10', to: '2028-05-31' });
    const picking = jobs('2027-12-25').find(({ kind }) => kind === 'harvest');
    expect(picking?.window).toEqual({ from: '2028-03-15', to: '2028-05-31' });
  });

  it('makes way for what is planned in its place', () => {
    const leek = builtInCatalogue.crop('leek') as Crop;
    const until = (from: string) => {
      const plan = { plantOut: { from, to: from } };
      const next = aRow(aPlanting(leek, { bedId: '1', methodId: 'plants', plan, actual: {} }));
      const all = jobs('2027-12-25', [{ ...next, id: 'next' }]);
      const picking = all.find(({ kind }) => kind === 'harvest');
      return [clearing(all)?.window.to, picking?.window.to];
    };
    expect(until('2028-05-25')).toEqual(['2028-05-24', '2028-05-24']);
    expect(until('2028-04-10')).toEqual(['2028-04-09', '2028-04-09']);
    // Too early for a spring crop, but it can stand until then.
    expect(until('2028-03-01')[0]).toBe('2028-02-29');
  });
});

describe('a crop that is picked after its season', () => {
  const carrots: Planting = {
    ...aRow(
      aPlanting(builtInCatalogue.crop('carrot') as Crop, {
        bedId: '1',
        methodId: 'direct-sow',
        plan: {},
        actual: { sowDirect: '2026-05-05', firstHarvest: '2026-08-10' },
      }),
    ),
    id: 'carrots',
  };
  const picked = (date: string) => aHarvest({ plantingId: 'carrots', date });
  const today = '2026-12-28';
  const [there] = placePlantings(
    records({ plantings: [carrots], harvests: [picked('2026-08-10'), picked('2026-12-22')] }),
    outlook({ today, library: builtInCatalogue }),
  );

  it('is not gone, and its ground is not free', () => {
    if (!there) throw new Error('It is on the plot');
    expect(expectationOf(carrots, there.ctx).gone).not.toBeNull();
    expect(expectationOf(there.planting, there.ctx).gone).toBeNull();
    expect((groundPeriod(there.planting, there.ctx)?.until ?? '') > '2026-12-22').toBe(true);
  });

  it('was not over before the last picking, when that is noted late', () => {
    const window = { from: '2026-10-04', to: '2026-10-04' };
    expect(likelyDay({ window }, today)).toBe('2026-10-04');
    expect(likelyDay({ window }, today, there?.planting)).toBe('2026-12-22');
  });

  it('has its planting noted for when it was due, however long the user means to keep it', () => {
    const window = { from: '2026-06-05', to: '2026-06-13' };
    const last = { from: '2026-09-01', to: '2026-09-08' };
    const kept = {
      ...{ actual: {}, plan: { lastHarvest: last } },
      pinned: [{ stage: 'lastHarvest' as const, sooner: 0 }],
    };
    const on = (stage: 'plantOut' | 'lastHarvest', day: string) =>
      likelyDay({ window, action: { stage } }, day, kept);
    expect(on('plantOut', '2026-07-10')).toBe('2026-06-09');
    expect(on('lastHarvest', '2026-10-01')).toBe('2026-09-01');
  });

  it('is still watered', () => {
    const crop = builtInCatalogue.crop('carrot');
    const harvests = [picked('2026-12-22')];
    expect(groundSpell(carrots, crop, today)?.to).not.toBeNull();
    expect(groundSpell(carrots, crop, today, { harvests })?.to).toBeNull();
  });
});

describe('garlic that is still in the ground when it should have been lifted', () => {
  it('goes by the forecast, and is not taken for eaten', () => {
    const crop = builtInCatalogue.crop('garlic') as Crop;
    const garlic: Planting = {
      ...aRow(
        aPlanting(crop, {
          bedId: '1',
          methodId: 'autumn-sets',
          actual: { plantOut: '2026-10-20' },
        }),
      ),
      id: 'garlic',
    };
    const window = { from: '2027-07-20', to: '2027-07-28' };
    const jobs = (known: boolean) =>
      plotTasks(records({ plantings: [garlic] }), {
        ...outlook({ today: '2027-07-19', library: builtInCatalogue }),
        forecasts: new Map(
          known ? [['garlic', { firstHarvest: window, lastHarvest: window, driftDays: 30 }]] : [],
        ),
      }).filter(({ kind }) => kind === 'harvest');
    expect(jobs(false)).toMatchObject([{ title: 'What became of the garlic?' }]);
    expect(jobs(true)).toMatchObject([
      { key: 'garlic:firstHarvest', title: 'Lift garlic', window },
    ]);
  });
});

describe('parsnips that nobody has noted as lifted', () => {
  const parsnip = builtInCatalogue.crop('parsnip') as Crop;
  const beans = builtInCatalogue.crop('broad-bean') as Crop;
  const parsnips: Planting = {
    ...aRow(
      aPlanting(parsnip, {
        bedId: '1',
        methodId: 'direct-sow',
        actual: { sowDirect: '2026-04-15' },
      }),
    ),
    id: 'parsnips',
  };
  const next = (over: Partial<Planting> = {}): Planting => ({
    ...aRow(
      aPlanting(beans, {
        bedId: '1',
        methodId: 'direct-sow',
        seasonYear: 2027,
        actual: {},
        plan: { sowDirect: { from: '2027-03-19', to: '2027-04-02' } },
        ...over,
      }),
    ),
    id: 'beans',
  });
  const harvest = (today: ISODate, plantings: Planting[]) => {
    const window = { from: '2026-10-25', to: '2027-04-30' };
    const [job] = plotTasks(records({ plantings }), {
      ...outlook({ today, library: builtInCatalogue }),
      forecasts: new Map([
        ['parsnips', { firstHarvest: window, lastHarvest: window, driftDays: 0 }],
      ]),
    }).filter(({ kind, plantingId }) => kind === 'harvest' && plantingId === 'parsnips');
    return job;
  };

  it('are asked after from the day on which their harvest was said to end', () => {
    expect(harvest('2027-04-30', [parsnips])?.title).toBe('Lift parsnips');
    const asked = harvest('2027-05-01', [parsnips]);
    expect(asked?.title).toBe('What became of the parsnips?');
    expect(asked?.window.to).toBe('2027-04-30');
  });

  it('are asked after once something else has gone in where they stand', () => {
    const asked = (today: ISODate, over: Partial<Planting> = {}, mine: Partial<Planting> = {}) =>
      askWhatMadeWay(
        ['beans'],
        placePlantings(
          records({ plantings: [{ ...parsnips, ...mine }, next(over)] }),
          outlook({ today, library: builtInCatalogue }),
        ),
        today,
      );
    expect(asked('2027-03-20')).toMatchObject([
      {
        key: 'parsnips:over',
        title: 'What became of the parsnips?',
        action: { stage: 'lastHarvest' },
      },
    ]);
    expect(asked('2027-03-20')[0]?.window.to).toBe('2027-03-20');
    // Not those that are young yet, that are gone, or that stand elsewhere.
    expect(asked('2026-06-20')).toEqual([]);
    const gone = { actual: { ...parsnips.actual, lastHarvest: '2027-03-01' } };
    expect(asked('2027-03-20', {}, gone)).toEqual([]);
    expect(asked('2027-03-20', { bedId: '2' })).toEqual([]);
    const half = (x: number) => ({ region: { type: 'rect' as const, x, y: 0, w: 150, h: 120 } });
    expect(asked('2027-03-20', half(150), half(0))).toEqual([]);
    expect(asked('2027-03-20', half(0), half(0))).toHaveLength(1);
  });

  it('are to make way for what is sown there next, and not for what stands beside them', () => {
    const wanted = (today: ISODate, over?: Partial<Planting>) =>
      harvest(today, [parsnips, next(over)])?.reasons.find(({ kind }) => kind === 'follow-on');
    const said = { kind: 'follow-on', cropId: 'broad-bean', date: '2027-03-19' };
    expect(wanted('2027-02-10')).toBeUndefined();
    expect(wanted('2027-03-10')).toEqual(said);
    expect(wanted('2027-03-25')).toEqual(said);
    expect(wanted('2027-03-10', { bedId: '2' })).toBeUndefined();
  });
});

describe('jobs for frosty nights', () => {
  const flowers: Crop = {
    ...strawberry,
    perennial: {
      yearsToFirstHarvest: 1,
      harvestWindows: [['06-05', '07-10']],
      yearlyCare: [
        { name: 'Cover flowers on frosty nights', window: ['04-10', '05-25'], note: 'A tip' },
        { name: 'Put down straw', window: ['05-15', '06-10'] },
      ],
    },
  };
  const orchard: Crop = {
    ...apple,
    perennial: {
      yearsToFirstHarvest: 3,
      harvestWindows: [['09-01', '10-15']],
      yearlyCare: [{ name: 'Protect blossom from frost', window: ['04-10', '05-25'] }],
    },
  };
  const crops = [flowers, orchard];
  const own = { ...library, crop: (id: string) => crops.find((c) => c.id === id) };
  const plot = records({
    plantings: [
      aRow(aPlanting(flowers, { bedId: '1', plan: {}, actual: { plantOut: '2025-08-20' } }, 2027)),
    ],
    trees: [aTree('t1')],
  });
  const frostJobs = (today: string, minC?: Record<string, number>) =>
    plotTasks(
      plot,
      outlook({ today, library: own, weather: minC && forecast(today, minC) }),
    ).filter((t) => /frost/.test(t.title));

  it('come up for the night they are needed, each time anew', () => {
    const [flowersJob, ...others] = frostJobs('2027-05-02', { '2027-05-03': 1 });
    expect(others).toEqual([]); // the air is too warm to harm blossom on a tree
    expect(flowersJob).toMatchObject({
      key: 'p1:yearly:cover-flowers-on-frosty-nights:2027:2027-05-03',
      window: { from: '2027-05-02', to: '2027-05-02' },
      reasons: [
        { kind: 'frost-risk', tMinC: 1 },
        { kind: 'text', text: 'A tip' },
      ],
    });
    expect(frostJobs('2027-05-02', { '2027-05-04': -1 }).map((t) => t.window)).toEqual([
      { from: '2027-05-02', to: '2027-05-03' },
      { from: '2027-05-02', to: '2027-05-03' },
    ]);
  });

  it('stay away while no frost is near, and out of season', () => {
    expect(frostJobs('2027-05-02', {})).toEqual([]);
    expect(frostJobs('2027-05-02', { '2027-05-06': -1 })).toEqual([]);
    expect(frostJobs('2027-03-02', { '2027-03-03': -1 })).toEqual([]);
  });

  it('stand for the whole season when there is no forecast', () => {
    expect(frostJobs('2027-05-02').map((t) => t.window)).toEqual([
      { from: '2027-04-10', to: '2027-05-25' },
      { from: '2027-04-10', to: '2027-05-25' },
    ]);
  });
});

describe('latestPicking', () => {
  it('takes the newest harvest of each planting and tree', () => {
    const picked = latestPicking([
      aHarvest({ plantingId: 'p1', date: '2027-06-12' }),
      aHarvest({ plantingId: 'p1', date: '2027-06-03' }),
      aHarvest({ treeId: 't1', date: '2027-09-03' }),
    ]);
    expect([...picked]).toEqual([
      ['p1', '2027-06-12'],
      ['t1', '2027-09-03'],
    ]);
  });
});
