import { describe, expect, it } from 'vitest';
import { builtInCrops } from '../../data/crops';
import { type GeneralJob, generalJobs, type JobNeed } from '../../data/tables/general-jobs';
import { addDays } from '../dates';
import { aDay } from '../schedule/test-crops';
import type {
  Amendment,
  Area,
  Bed,
  Planting,
  SeedPacket,
  Structure,
  Support,
  TaskState,
  WateringMethod,
} from '../types';
import type { CropLibrary, PlotOutlook } from './gather';
import {
  areMonthJobsOn,
  inMonth,
  type MonthJob,
  monthJobs,
  monthJobWhen,
  putAwayJobs,
  showAgain,
} from './month';
import type { PlotContents } from './plot-contents';
import { aBed, aHarvest, aTree, forecast, outlook, records } from './test-plot';

const library: CropLibrary = {
  crop: (id) => builtInCrops.find((crop) => crop.id === id),
  variety: () => undefined,
};
const at = (today: string, over: Partial<PlotOutlook> = {}) => outlook({ today, library, ...over });

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
const place = {
  ...meta,
  plotId: 'plot',
  z: 0,
  shape: { type: 'rect', x: 0, y: 0, w: 100, h: 100 },
} as const;
let count = 0;
const aStructure = (kind: Structure['kind']): Structure => ({
  ...place,
  id: `structure-${++count}`,
  name: `Our ${kind}`,
  kind,
});
const anArea = (kind: Area['kind'], over: Partial<Area> = {}): Area => ({
  ...place,
  id: `area-${++count}`,
  kind,
  ...over,
});
const grown = (cropId: string, over: Partial<Planting> = {}): Planting => ({
  ...meta,
  id: `planting-${++count}`,
  plotId: 'plot',
  bedId: '1',
  cropId,
  methodId: 'indoor-sow',
  layout: 'rows',
  seasonYear: 2027,
  plan: {},
  actual: { plantOut: '2027-06-01' },
  seed: 1,
  ...over,
});
const amended = (bedId: string, over: Partial<Amendment>): Amendment => ({
  ...meta,
  id: `amendment-${++count}`,
  bedId,
  date: '2027-09-10',
  kind: 'compost',
  ...over,
});
const decided = (id: string, over: Partial<TaskState>): TaskState => ({
  ...meta,
  id: `state-${++count}`,
  updatedAt: count,
  taskKey: id === 'month' ? id : `month:${id}`,
  state: 'done',
  ...over,
});

const defaults = {
  soil: 'loam',
  wateringMethod: 'can',
  canLitres: 9,
  hoseLitresPerMin: 10,
} as const;
const wateredBy = (wateringMethod: WateringMethod): PlotContents['plot'] => ({
  ground: 'soil',
  defaults: { ...defaults, wateringMethod },
  createdAt: 0,
});
const plotOf = (over: Partial<PlotContents> = {}): PlotContents => ({
  ...records(),
  plot: wateredBy('can'),
  areas: [],
  structures: [],
  seedPackets: [],
  growItems: [],
  taskStates: [],
  ...over,
});

const all = ({ shown, more }: ReturnType<typeof monthJobs>): MonthJob[] => [...shown, ...more];
const titles = (contents: PlotContents, today: string, over?: Partial<PlotOutlook>) =>
  all(monthJobs(contents, at(today, over))).map(({ title }) => title);
const jobOf = (id: string, contents: PlotContents, today: string, over?: Partial<PlotOutlook>) =>
  all(monthJobs(contents, at(today, over))).find(({ key }) => key === `month:${id}`);

/** Made-up jobs, for the rules that have nothing to do with which jobs there are. */
const aJob = (id: string, over: Partial<GeneralJob> = {}): GeneralJob => ({
  id,
  title: `Do the ${id}`,
  why: 'It helps.',
  how: ['Start.', 'Stop.'],
  season: ['05-01', '06-15'],
  sources: [{ name: 'Nobody', page: 'https://example.org/' }],
  ...over,
});
const ids = (jobs: readonly GeneralJob[], today: string, taskStates: TaskState[] = []) => {
  const { shown, more, done } = monthJobs(plotOf({ taskStates }), at(today), jobs);
  const names = (list: MonthJob[]) => list.map(({ key }) => key.replace('month:', '')).join(' ');
  return `${names(shown)}${more.length > 0 ? ` + ${names(more)}` : ''}${done ? ` (${done} done)` : ''}`;
};

describe('when a general job comes up', () => {
  it('goes by its season, from the first day to the last', () => {
    const jobs = [aJob('a')];
    expect(ids(jobs, '2027-04-30')).toBe('');
    expect(ids(jobs, '2027-05-01')).toBe('a');
    expect(ids(jobs, '2027-06-15')).toBe('a');
    // Nothing is overdue. What was not done has gone.
    expect(ids(jobs, '2027-06-16')).toBe('');
  });

  it('can run over new year, and to the end of February', () => {
    const jobs = [aJob('a', { season: ['11-15', '02-29'] })];
    expect(ids(jobs, '2026-11-14')).toBe('');
    expect(ids(jobs, '2026-11-15')).toBe('a');
    expect(ids(jobs, '2027-02-28')).toBe('a');
    expect(ids(jobs, '2027-03-01')).toBe('');
    expect(ids(jobs, '2028-02-29')).toBe('a');
    expect(monthJobs(plotOf(), at('2027-01-10'), jobs).shown[0]?.season).toEqual({
      from: '2026-11-15',
      to: '2027-02-28',
    });
  });

  it('waits for the first bed', () => {
    const { shown, more } = monthJobs(plotOf({ beds: [] }), at('2027-01-10'));
    expect([shown, more]).toEqual([[], []]);
  });

  it('puts first what runs out soonest, and the usual order on the same day', () => {
    const jobs = [
      aJob('monthly', { season: ['04-01', '09-30'], isMonthly: true }),
      aJob('long', { season: ['04-01', '08-31'] }),
      aJob('end of May', { season: ['04-01', '05-31'] }),
      aJob('last monthly', { season: ['04-01', '05-20'], isMonthly: true }),
      aJob('as long', { season: ['05-01', '08-31'] }),
    ];
    // What comes back next month runs out with this one, and gives way to what does not come back.
    const inMay = 'last monthly end of May monthly long';
    expect(ids(jobs, '2027-05-10')).toBe(`${inMay} + as long`);
  });

  it('is four at the most, less by one for each that has been done this month', () => {
    const jobs = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => aJob(id));
    const done = (...which: string[]) => which.map((id) => decided(id, { doneAt: '2027-05-06' }));
    expect(ids(jobs, '2027-05-10')).toBe('a b c d + e f');
    expect(ids(jobs, '2027-05-10', done('b'))).toBe('a c d + e f (1 done)');
    expect(ids(jobs, '2027-05-10', done('b', 'a', 'e'))).toBe('c + d f (3 done)');
    expect(ids(jobs, '2027-05-10', done('b', 'a', 'e', 'f'))).toBe(' + c d (4 done)');
    expect(ids(jobs, '2027-05-10', done('a', 'b', 'c', 'd', 'e'))).toBe(' + f (5 done)');
    // A new month has room again, and what is done stays done.
    expect(ids(jobs, '2027-06-01', done('b', 'a', 'e', 'f'))).toBe('c d');
    // One that is skipped leaves its place to the next.
    const skipped = decided('a', { state: 'snoozed', until: '2027-06-16' });
    expect(ids(jobs, '2027-05-10', [skipped])).toBe('b c d e + f');
  });
});

describe('what the user has said about a general job', () => {
  const once = [aJob('a', { season: ['11-15', '02-29'] })];
  const monthly = [aJob('a', { season: ['03-15', '09-30'], isMonthly: true })];

  it('is done for this season, and comes back in the next', () => {
    const done = [decided('a', { doneAt: '2026-11-20' })];
    expect(ids(once, '2026-11-25', done)).toBe(' (1 done)');
    expect(ids(once, '2027-02-20', done)).toBe('');
    expect(ids(once, '2027-11-15', done)).toBe('a');
  });

  it('comes back next month if it is done every month, but not within two weeks', () => {
    const early = [decided('a', { doneAt: '2027-05-03' })];
    expect(ids(monthly, '2027-05-31', early)).toBe(' (1 done)');
    expect(ids(monthly, '2027-06-01', early)).toBe('a');
    const late = [decided('a', { doneAt: '2027-05-28' })];
    expect(ids(monthly, '2027-06-10', late)).toBe('');
    expect(ids(monthly, '2027-06-11', late)).toBe('a');
  });

  it('can be to put it off, or to hide it for good', () => {
    const putOff = [decided('a', { state: 'snoozed', until: '2027-06-01' })];
    expect(ids(monthly, '2027-05-31', putOff)).toBe('');
    expect(ids(monthly, '2027-06-01', putOff)).toBe('a');
    const hidden = [decided('a', { state: 'dismissed' })];
    expect(ids(monthly, '2029-05-31', hidden)).toBe('');
  });

  it('goes by the latest word, whatever order the records are in', () => {
    const states = [
      decided('a', { state: 'dismissed', updatedAt: 1 }),
      decided('a', { doneAt: '2027-04-02', updatedAt: 3 }),
      decided('a', { state: 'snoozed', until: '2027-09-01', updatedAt: 2 }),
    ];
    expect(ids(monthly, '2027-05-10', states)).toBe('a');
    expect(ids(monthly, '2027-05-10', states.toReversed())).toBe('a');
  });

  it('can be to leave out all of them, and to have them back', () => {
    const off = [decided('month', { state: 'dismissed' })];
    expect(areMonthJobsOn([])).toBe(true);
    expect(areMonthJobsOn(off)).toBe(false);
    expect(ids(monthly, '2027-05-10', off)).toBe('');
  });

  it('can be to show it again next month, or in the next season, by the name of the month', () => {
    const times = (jobs: GeneralJob[], today: string) => {
      const [job] = monthJobs(plotOf(), at(today), jobs).shown;
      return job && showAgain(job, today).map(({ when, until }) => `${inMonth(when)}: ${until}`);
    };
    expect(times(once, '2026-12-05')).toEqual([
      'next month: 2027-01-01',
      'in November: 2027-03-01',
    ]);
    // In November itself, that would be taken for this one.
    expect(times(once, '2026-11-20')).toEqual([
      'next month: 2026-12-04',
      'next November: 2027-03-01',
    ]);
    expect(times(monthly, '2027-05-05')).toEqual([
      'next month: 2027-06-01',
      'in March: 2027-10-01',
    ]);
    // At the end of a month, the first of the next is too near.
    expect(times(monthly, '2027-05-28')?.[0]).toBe('next month: 2027-06-11');
    expect(times(monthly, '2027-08-31')?.[0]).toBe('next month: 2027-09-14');
    // In the last month of the season, there is no next one.
    expect(times(monthly, '2027-09-05')).toEqual(['in March: 2027-10-01']);
    expect(times(once, '2027-02-05')).toEqual(['in November: 2027-03-01']);
  });

  it('holds until the day that was offered', () => {
    for (const jobs of [once, monthly]) {
      for (const today of ['2027-01-05', '2027-05-05', '2027-05-28', '2027-09-30', '2027-12-24']) {
        const [job] = monthJobs(plotOf(), at(today), jobs).shown;
        if (!job) continue;
        for (const { until } of showAgain(job, today)) {
          const states = [decided('a', { state: 'snoozed', until })];
          expect(ids(jobs, today, states), today).toBe('');
          expect(ids(jobs, addDays(until, -1), states), today).toBe('');
          // It is back on that day, or when the next season opens.
          const next = addDays(until, 200);
          const days = Array.from({ length: 366 }, (_, i) => addDays(until, i));
          expect(
            days.some((day) => ids(jobs, day, states) === 'a'),
            next,
          ).toBe(true);
        }
      }
    }
  });

  it('can be looked up in Settings and taken back', () => {
    const jobs = [
      ...once,
      aJob('b', { title: 'Clean the {greenhouse}', needs: 'under-cover' }),
      aJob('c'),
      aJob('d', { season: ['03-15', '09-30'], isMonthly: true }),
      aJob('e'),
    ];
    const states = [
      decided('a', { state: 'snoozed', until: '2027-03-01' }),
      decided('b', { state: 'dismissed' }),
      decided('c', { state: 'snoozed', until: '2027-05-01' }),
      decided('d', { state: 'snoozed', until: '2027-02-01' }),
      decided('e', { doneAt: '2027-01-02' }),
      decided('from an older version', { state: 'dismissed' }),
    ];
    const rows = putAwayJobs(states, '2027-02-10', jobs);
    expect(rows.map(({ title, detail }) => [title, detail])).toEqual([
      ['Do the a', 'Comes back in November'],
      ['Clean the greenhouse', 'Hidden for good'],
      ['Do the c', 'Comes back in May'],
    ]);
    expect(rows[1]?.key).toBe('month:b');
    const skipped = [decided('c', { state: 'snoozed', until: '2027-06-16' })];
    expect(putAwayJobs(skipped, '2027-05-10', jobs)[0]?.detail).toBe('Comes back next May');
    // A month that was skipped at its end is over before the next one.
    const month = [decided('d', { state: 'snoozed', until: '2027-06-11' })];
    expect(putAwayJobs(month, '2027-05-28', jobs)[0]?.detail).toBe('Comes back in June');
  });
});

describe('which plots a general job is for', () => {
  const packet = { ...meta, id: 'packet', cropId: 'kale', varietyName: 'Nero' } as SeedPacket;
  /** A day in the season of the job, a plot that it is for, and what it is called there. */
  const cases: [JobNeed, string, Partial<PlotContents>, title: string][] = [
    ['annual-bed', '2027-02-10', {}, 'Warm a bed for the first sowings'],
    ['bare-bed', '2027-09-20', {}, 'Get in compost for the beds'],
    [
      'building',
      '2027-09-20',
      { structures: [aStructure('shed')] },
      'Check the shed before winter',
    ],
    ['butt', '2027-10-10', { structures: [aStructure('waterbutt')] }, 'Clean out the water butt'],
    ['compost', '2027-05-10', { structures: [aStructure('compost')] }, 'Turn the compost'],
    ['empty-seed-box', '2027-01-10', {}, 'Order seed for the year ahead'],
    ['grass', '2027-05-10', { areas: [anArea('grass')] }, 'Cut the grass and its edges'],
    [
      'greenhouse',
      '2027-05-10',
      { structures: [aStructure('polytunnel')] },
      'Get the polytunnel ready for hot days',
    ],
    ['hedge', '2027-10-10', { areas: [anArea('hedge')] }, 'Cut the hedge'],
    ['hose', '2027-11-10', { plot: wateredBy('hose') }, 'Drain the hose and put it away'],
    ['pond', '2027-10-10', { areas: [anArea('pond')] }, 'Put a net over the pond'],
    [
      'stored-crop',
      '2027-10-10',
      { plantings: [grown('onion', { actual: { plantOut: '2027-03-20', clear: '2027-08-20' } })] },
      'Check the onions in store',
    ],
    [
      'support',
      '2027-10-20',
      { plantings: [grown('runner-bean')] },
      'Clean the canes and put them away',
    ],
    [
      'timber-bed',
      '2027-02-10',
      { beds: [aBed('1', { raised: true })] },
      'Look behind the boards of the beds',
    ],
    [
      'under-cover',
      '2027-11-10',
      { structures: [aStructure('coldframe')] },
      'Clean the cold frame',
    ],
    ['winter-net', '2028-01-20', { plantings: [grown('kale')] }, 'Check the nets over the kale'],
    [
      'woodchip',
      '2027-11-10',
      { areas: [anArea('path', { surface: 'woodchip' })] },
      'Top up the woodchip on the paths',
    ],
  ];
  /** A plot with none of it. It is over a year old, so that its records are all there is to know. */
  const none: Partial<PlotContents> = {
    beds: [aBed('p', { use: 'perennial' })],
    seedPackets: [packet],
  };

  it.each(cases)('%s', (need, today, contents, title) => {
    const jobs = generalJobs.filter((job) => job.needs === need);
    expect(jobs.length).toBeGreaterThan(0);
    const find = (over: Partial<PlotContents>) =>
      all(monthJobs(plotOf(over), at(today), jobs)).map((job) => job.title);
    expect(find(contents)).toContain(title);
    expect(find(none)).toEqual([]);
  });

  it('has a case here for every need', () => {
    const needs = new Set(generalJobs.flatMap((job) => job.needs ?? []));
    expect(new Set(cases.map(([need]) => need))).toEqual(needs);
  });

  it('names what there is, and several of a kind', () => {
    const structures = [aStructure('greenhouse'), aStructure('coldframe'), aStructure('coldframe')];
    expect(titles(plotOf({ structures }), '2027-11-10')).toContain(
      'Clean the greenhouse and cold frames',
    );
    // A bed can be in a tunnel that nobody has drawn on the plot.
    const beds = [aBed('1', { cover: 'polytunnel' })];
    expect(titles(plotOf({ beds }), '2027-11-10')).toContain('Clean the polytunnel');
    const three = [aStructure('shed'), aStructure('greenhouse'), aStructure('polytunnel')];
    expect(titles(plotOf({ structures: three }), '2027-09-10')).toContain(
      'Check the shed, greenhouse and polytunnel before winter',
    );
    const four = [...three, aStructure('coldframe')];
    expect(titles(plotOf({ structures: four }), '2027-09-10')).toContain(
      'Check the buildings before winter',
    );
  });

  it('takes the ground between the beds as well', () => {
    const ground = (surface: PlotContents['plot']['ground']) =>
      plotOf({ plot: { ground: surface, defaults, createdAt: 0 } });
    expect(titles(ground('grass'), '2027-05-10')).toContain('Cut the grass and its edges');
    expect(titles(ground('woodchip'), '2027-12-10')).toContain('Top up the woodchip on the paths');
    // The map draws a path as woodchip until somebody says otherwise.
    const paths = (over?: Partial<Area>) => plotOf({ areas: [anArea('path', over)] });
    const topUp = 'Top up the woodchip on the paths';
    expect(titles(paths(), '2027-12-10')).toContain(topUp);
    expect(titles(paths({ surface: 'gravel' }), '2027-12-10')).not.toContain(topUp);
    expect(titles(paths({ surface: 'grass' }), '2027-05-10')).toContain(
      'Cut the grass and its edges',
    );
  });

  it('goes by how the plot is watered, and not by a tap, which can be a trough', () => {
    const drain = 'Drain the hose and put it away';
    const structures = [aStructure('tap')];
    expect(titles(plotOf({ structures }), '2027-11-10')).not.toContain(drain);
    expect(titles(plotOf({ plot: wateredBy('drip') }), '2027-11-10')).toContain(drain);
  });

  it('leaves out the steps for what is not there', () => {
    const steps = (over: Partial<PlotContents>) =>
      jobOf('ready-to-water', plotOf(over), '2027-04-10')?.how.join(' ');
    expect(steps({})).toMatch(/^Scrub out the watering cans\. Find out when/);
    const structures = [aStructure('waterbutt')];
    expect(steps({ structures })).toMatch(/cans\. Clear the gutter .+ works\. Find out when/);
    expect(steps({ structures, plot: wateredBy('hose') })).toMatch(/gutter .+hose back on/);
  });

  it('leaves a hedge that is green all winter until it grows', () => {
    const evergreen = anArea('hedge', { evergreen: true });
    expect(titles(plotOf({ areas: [evergreen] }), '2027-11-10')).not.toContain('Cut the hedge');
    const areas = [evergreen, anArea('hedge', { evergreen: false })];
    expect(titles(plotOf({ areas }), '2027-11-10')).toContain('Cut the hedge');
  });

  it('takes a raised bed to have boards, until it is said to have none', () => {
    const boards = 'Look behind the boards of the beds';
    const beds = (over: Partial<Bed>) => titles(plotOf({ beds: [aBed('1', over)] }), '2027-02-10');
    expect(beds({ raised: false })).not.toContain(boards);
    expect(beds({ raised: true, edging: 'brick' })).not.toContain(boards);
    expect(beds({ raised: false, edging: 'timber' })).toContain(boards);
  });
});

describe('the crops in store', () => {
  const picked = { plantOut: '2027-03-20', lastHarvest: '2027-08-20' };
  const stored = (contents: Partial<PlotContents>, today = '2027-12-05') =>
    jobOf('check-stores', plotOf(contents), today)?.title;

  it('are the ones of this year that keep, once some have been picked', () => {
    const onions = grown('onion', { actual: picked });
    expect(stored({ plantings: [onions] })).toBe('Check the onions in store');
    expect(stored({ plantings: [onions] }, '2028-03-20')).toBe('Check the onions in store');
    expect(stored({ plantings: [grown('onion', { actual: { plantOut: '2027-03-20' } })] })).toBe(
      undefined,
    );
    expect(stored({ plantings: [grown('lettuce', { actual: picked })] })).toBe(undefined);
    expect(stored({ plantings: [grown('onion', { actual: picked, seasonYear: 2026 })] })).toBe(
      undefined,
    );
    expect(stored({ plantings: [grown('onion', { actual: picked, failed: true })] })).toBe(
      undefined,
    );
  });

  it('count from the harvest log too', () => {
    const potatoes = grown('potato-maincrop', { id: 'spuds', actual: { plantOut: '2027-04-20' } });
    const harvests = [aHarvest({ plantingId: 'spuds', date: '2027-10-02' })];
    expect(stored({ plantings: [potatoes], harvests })).toBe(
      'Check the maincrop potatoes in store',
    );
  });

  it('are the apples of this year, and not those of the year before', () => {
    const trees = [aTree('t1'), aTree('t2', { cropId: 'plum' })];
    const from = (treeId: string, date: string) => ({
      trees,
      harvests: [aHarvest({ treeId, date })],
    });
    expect(stored(from('t1', '2027-09-20'))).toBe('Check the apples in store');
    expect(stored(from('t1', '2026-09-20'))).toBe(undefined);
    expect(stored(from('t2', '2027-08-20'))).toBe(undefined);
    expect(stored({ trees })).toBe(undefined);
  });

  it('are named up to three', () => {
    const named = ['onion', 'garlic', 'shallot'].map((id) => grown(id, { actual: picked }));
    expect(stored({ plantings: named })).toBe('Check the onions, garlic and shallots in store');
    const four = [...named, grown('winter-squash', { actual: picked })];
    expect(stored({ plantings: four })).toBe('Check the crops in store');
  });

  it('are anybody’s guess in the first winter with the app', () => {
    const added = (day: string) => ({
      plot: { ground: 'soil', defaults, createdAt: Date.parse(day) } as const,
    });
    expect(stored(added('2027-12-01'))).toBe('Check the crops in store');
    expect(stored(added('2027-12-01'), '2028-01-05')).toBe('Check the crops in store');
    expect(stored(added('2027-12-01'), '2028-10-05')).toBe(undefined);
    expect(stored(added('2027-05-01'))).toBe(undefined);
  });
});

describe('the nets in winter', () => {
  const nets = (contents: Partial<PlotContents>) =>
    jobOf('check-nets', plotOf(contents), '2028-01-20')?.title;

  it('are over the brassicas that are still there', () => {
    const plantings = [grown('kale'), grown('brussels-sprouts'), grown('kale')];
    expect(nets({ plantings })).toBe('Check the nets over the kale and Brussels sprouts');
    expect(nets({ plantings: [grown('kale', { failed: true })] })).toBe(undefined);
    const gone = { plantOut: '2027-06-01', clear: '2028-01-10' };
    expect(nets({ plantings: [grown('kale', { actual: gone })] })).toBe(undefined);
    // Pigeons are not after leeks, and calabrese is over by then.
    expect(nets({ plantings: [grown('leek')] })).toBe(undefined);
  });

  it('are a fruit cage as well', () => {
    const structures = [aStructure('fruitcage')];
    expect(nets({ structures })).toBe('Check the nets over the soft fruit');
    const plantings = ['kale', 'brussels-sprouts', 'winter-cabbage'].map((id) => grown(id));
    expect(nets({ structures, plantings })).toBe(
      'Check the nets over the brassicas and soft fruit',
    );
  });
});

describe('the canes in autumn', () => {
  const canes = (plantings: Planting[], today = '2027-11-10') =>
    jobOf('store-canes', plotOf({ plantings }), today)?.title;
  const with_ = (support: Support) => grown('runner-bean', { support });

  it('are what held up the crops of this year', () => {
    expect(canes([with_('wigwam'), with_('canes')])).toBe('Clean the canes and put them away');
    expect(canes([with_('net'), with_('double-row')])).toBe(
      'Clean the nets and canes and put them away',
    );
    expect(canes([with_('existing')])).toBe(undefined);
    expect(canes([with_('none')])).toBe(undefined);
    expect(canes([grown('runner-bean', { seasonYear: 2026 })])).toBe(undefined);
    // These were planned, and never sown.
    const plan = { sowDirect: { from: '2027-05-20', to: '2027-06-10' } };
    expect(canes([grown('runner-bean', { plan, actual: {} })])).toBe(undefined);
    // The wires of a raspberry stay where they are.
    expect(canes([grown('summer-raspberry')])).toBe(undefined);
  });

  it('stay where they are for as long as a crop still leans on them', () => {
    const winter = ['brussels-sprouts', 'cavolo-nero', 'purple-sprouting-broccoli'];
    const sown = grown('broad-bean', {
      methodId: 'autumn-direct-sow',
      actual: { sowDirect: '2027-10-19' },
    });
    for (const day of ['2027-10-20', '2027-11-20', '2027-12-10']) {
      for (const id of winter) expect(canes([grown(id)], day), id).toBe(undefined);
      expect(canes([sown], day)).toBe(undefined);
      // Bought plants that went out early are not over by the calendar either, as long as they stand.
      const early = grown('cavolo-nero', {
        methodId: 'plants',
        actual: { plantOut: '2027-04-05' },
      });
      expect(canes([early], day)).toBe(undefined);
    }
    const cleared = { plantOut: '2027-06-01', clear: '2027-12-01' };
    for (const id of winter) {
      expect(canes([grown(id, { actual: cleared })], '2027-12-10'), id).toBe(
        'Clean the canes and put them away',
      );
    }
    // Tomatoes go on until the first frost, and are over by November, logged or not.
    const [picked, over] = ['2027-10-15', '2027-11-01'].map((day) => canes([grown('tomato')], day));
    expect([picked, over]).toEqual([undefined, 'Clean the canes and put them away']);
  });

  it('are not for beans that went up the sweetcorn, also once that has been cleared', () => {
    const actual = { plantOut: '2027-06-01', clear: '2027-10-10' };
    const corn = grown('sweetcorn', { id: 'corn', actual });
    const beans = grown('climbing-french-bean', { hostId: 'corn', actual });
    expect(canes([corn, beans])).toBe(undefined);
    expect(canes([{ ...corn, cropId: 'kale' }, beans])).toBe('Clean the canes and put them away');
    // It fell over in July, so something else had to hold them up.
    const fallen = { ...corn, failed: true, actual: { plantOut: '2027-06-01' } };
    expect(canes([fallen, beans])).toBe('Clean the canes and put them away');
    // All three sisters, where the squash is the one that the others joined.
    const squash = grown('winter-squash', { id: 'squash', actual });
    const [tall, up] = [corn, beans].map((one) => ({ ...one, hostId: 'squash' })) as [
      Planting,
      Planting,
    ];
    expect(canes([squash, tall, up])).toBe(undefined);
    expect(canes([squash, up])).toBe('Clean the canes and put them away');
    // These beans were there first, so they had canes when the sweetcorn joined them.
    const [first, late] = [
      { ...beans, id: 'beans', hostId: undefined },
      { ...corn, hostId: 'beans' },
    ];
    expect(canes([first, late])).toBe('Clean the canes and put them away');
  });
});

describe('ordering seed', () => {
  it('is left to the seed box as soon as that has something to go by', () => {
    const order = (over: Partial<PlotContents>) =>
      jobOf('order-seed', plotOf(over), '2027-01-10')?.title;
    expect(order({})).toBe('Order seed for the year ahead');
    // It lists what the plan still lacks by itself.
    expect(order({ plantings: [grown('kale', { actual: {}, plan: planned })] })).toBe(undefined);
    const wanted = { ...meta, id: 'wish', plotId: 'plot', seasonYear: 2027, cropId: 'kale' };
    expect(order({ growItems: [wanted] })).toBe(undefined);
  });
  const planned = { sowIndoors: { from: '2027-04-20', to: '2027-05-20' } };
});

describe('what the plot adds to the reason', () => {
  const why = (...args: Parameters<typeof jobOf>) => jobOf(...args)?.why;

  it('is how much compost the beds take that have had none', () => {
    // Two beds of 3.6 square metres, at 25 litres on each.
    expect(why('get-compost', plotOf(), '2027-10-10')).toMatch(
      /each year\. At 2\.5 cm, 2 beds take about 180 litres, or 4 bags of 50\.$/,
    );
    const spread = (over: Partial<Amendment>) =>
      why('get-compost', plotOf({ amendments: [amended('1', over)] }), '2027-10-10');
    const forOne = /1 bed takes about 90 litres, or 2 bags of 50\.$/;
    const forBoth = /2 beds take about 180 litres, or 4 bags of 50\.$/;
    expect(spread({})).toMatch(forOne);
    expect(spread({ kind: 'manure' })).toMatch(forOne);
    expect(spread({ kind: 'mulch', mulch: 'compost' })).toMatch(forOne);
    expect(spread({ kind: 'mulch', mulch: 'straw' })).toMatch(forBoth);
    // That of last winter has been used up, and that of tomorrow is still to come.
    expect(spread({ date: '2027-02-10' })).toMatch(forBoth);
    expect(spread({ date: '2027-10-11' })).toMatch(forBoth);
    const all = [amended('1', {}), amended('2', {})];
    expect(why('get-compost', plotOf({ amendments: all }), '2027-10-10')).toBe(undefined);
    const dug = plotOf().beds.map((bed, i) => (i === 0 ? { ...bed, noDig: false } : bed));
    expect(why('get-compost', plotOf({ beds: dug }), '2027-10-10')).toMatch(forOne);

    const large = Array.from({ length: 13 }, (_, i) => aBed(String(i)));
    expect(why('get-compost', plotOf({ beds: large as Bed[] }), '2027-10-10')).toMatch(
      /13 beds take about 1,200 litres, or 24 bags of 50\.$/,
    );
  });

  it('is the next dry day', () => {
    const today = '2027-05-12';
    const words = (weather: PlotOutlook['weather'], hour = 9) =>
      why('hoe-weeds', plotOf(), today, { weather, hour });
    const plain = 'On a dry day they wither where they fall.';
    const wet = (days: number, over = { rainMm: 3 }) =>
      forecast(today).map((day, i) => (i < days ? { ...day, ...over } : day));
    expect(words(undefined)).toBe(plain);
    expect(words(wet(0))).toBe(`${plain} Today looks dry.`);
    expect(words(wet(0), 15)).toBe(`${plain} Tomorrow looks dry.`);
    expect(words(wet(1))).toBe(`${plain} Tomorrow looks dry.`);
    expect(words(wet(3))).toBe(`${plain} Sat 15 May looks dry.`);
    expect(words(wet(3).toReversed())).toBe(`${plain} Sat 15 May looks dry.`);
    expect(words(wet(7))).toBe(plain);
    // A chance of a shower is enough to say nothing.
    expect(words(forecast(today).map((day) => ({ ...day, rainProb: 60 })))).toBe(plain);
    expect(words([aDay('2027-05-11'), ...wet(8)])).toBe(plain);
  });

  it('is the first frost, once that is worked out for the plot', () => {
    expect(why('ready-for-frost', plotOf(), '2027-10-01')).toBe(
      'They have to be at hand on the first cold evening. Frost can come from about 15 Oct.',
    );
    const { frost } = at('2027-10-01');
    expect(
      why('ready-for-frost', plotOf(), '2027-10-01', { frost: { ...frost, source: 'default' } }),
    ).toBe('They have to be at hand on the first cold evening.');
  });
});

describe('when a general job can be done', () => {
  it('is said in words', () => {
    const words = (id: string, today: string) => {
      const job = jobOf(id, plotOf(), today);
      return job && monthJobWhen(job);
    };
    expect(words('clean-tools', '2027-12-10')).toBe('Any time from mid Nov to late Feb is fine.');
    expect(words('hoe-weeds', '2027-05-10')).toBe(
      'At least once a month, from mid Mar to late Sep.',
    );
  });
});
