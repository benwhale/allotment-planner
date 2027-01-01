import { describe, expect, it } from 'vitest';
import { builtInCatalogue as library } from '../../data/crops';
import type { CustomTask, ISODate, Planting, TaskState } from '../types';
import { type PlotOutlook, placePlantings } from './gather';
import type { PlotNames } from './names';
import { jobSheet, sheetMonths } from './sheet';
import { aBed, aRow, aTree, forecast, namesOf, outlook, records } from './test-plot';

const on = (today: ISODate, over: Partial<PlotOutlook> = {}) =>
  outlook({ today, library, ...over });
/** With the crops of the real library. */
const named = (contents: Parameters<typeof namesOf>[0]): PlotNames => ({
  ...namesOf(contents),
  crop: ({ plantingId, treeId }) => {
    const { plantings, trees } = contents;
    const planting = plantings.find(({ id }) => id === plantingId);
    return library.crop((planting ?? trees.find(({ id }) => id === treeId))?.cropId ?? '');
  },
});

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
let count = 0;
const job = (title: string, over: Partial<CustomTask> = {}): CustomTask => ({
  ...meta,
  id: `job-${++count}`,
  title,
  ...over,
});
const decided = (taskKey: string, over: Partial<TaskState>): TaskState => ({
  ...meta,
  id: `state-${++count}`,
  taskKey,
  state: 'done',
  ...over,
});
/** Without the general jobs of the month, which have tests of their own. */
const noUpkeep = decided('month', { state: 'dismissed' });

const planned = (cropId: string, bedId: string, plan: Planting['plan']): Planting =>
  aRow({
    id: `${cropId}-${bedId}`,
    plotId: 'plot',
    bedId,
    cropId,
    methodId: 'direct-sow',
    seasonYear: 2027,
    layout: 'rows',
    seed: 1,
    plan,
    actual: {},
  });

type Contents = Parameters<typeof jobSheet>[0];

const bare = {
  plot: {
    ground: 'grass',
    createdAt: 0,
    northBearingDeg: 0,
    defaults: { wateringMethod: 'can', canLitres: 10 },
  },
  areas: [],
  structures: [],
  seedPackets: [],
  growItems: [],
  taskStates: [],
} as unknown as Omit<Contents, keyof ReturnType<typeof records>>;

/** What the sheet says, a line for each job: 'Bed 2 | Dig | by 4 May'. */
function sheet(
  today: ISODate,
  over: Partial<Contents>,
  { ahead = 0, ...sky }: { ahead?: number; weather?: ReturnType<typeof forecast> } = {},
): string[] {
  const contents: Contents = { ...bare, ...records(), ...over };
  const month = sheetMonths(today).months[ahead];
  if (!month) throw new Error('No such month');
  const states = [noUpkeep, ...contents.taskStates];
  const places = jobSheet(
    { ...contents, taskStates: states },
    on(today, sky),
    month,
    named(contents),
  );
  return places.flatMap(({ place, jobs }) =>
    jobs.map(({ title, when }) => [place, title, when].join(' | ')),
  );
}

describe('the months to choose from', () => {
  it('are this one and the two after it, also over the end of a year', () => {
    const { months, likely } = sheetMonths('2027-12-10');
    expect(months).toEqual([
      { first: '2027-12-01', last: '2027-12-31', name: 'December', year: 2027 },
      { first: '2028-01-01', last: '2028-01-31', name: 'January', year: 2028 },
      { first: '2028-02-01', last: '2028-02-29', name: 'February', year: 2028 },
    ]);
    expect(likely.name).toBe('December');
  });

  it('start with the next one in the last week of a month', () => {
    expect(sheetMonths('2027-12-24').likely.name).toBe('December');
    expect(sheetMonths('2027-12-25').likely.name).toBe('January');
  });
});

describe('the sheet of a month', () => {
  it('goes place by place, with Bed 2 before Bed 10 and what has no bed last', () => {
    const beds = [aBed('10'), aBed('2')];
    const customTasks = [
      job('Mend the gate', { due: '2027-05-20' }),
      job('Dig', { bedId: '10', due: '2027-05-20' }),
      job('Weed', { bedId: '2', due: '2027-05-20' }),
    ];
    expect(sheet('2027-05-12', { beds, customTasks })).toEqual([
      'Bed 2 | Weed | 20 May',
      'Bed 10 | Dig | 20 May',
      'Around the plot | Mend the gate | 20 May',
    ]);
  });

  it('has what is late in the month that has begun, also on its first day, but not in the next', () => {
    const customTasks = [job('Mend the gate', { due: '2027-04-20' })];
    const late = ['Around the plot | Mend the gate | late, due by 20 Apr'];
    expect(sheet('2027-05-12', { customTasks })).toEqual(late);
    expect(sheet('2027-05-01', { customTasks })).toEqual(late);
    expect(sheet('2027-05-12', { customTasks }, { ahead: 1 })).toEqual([]);
  });

  it('has a job of no day in every month, without a day', () => {
    const customTasks = [job('Mend the gate')];
    const line = ['Around the plot | Mend the gate | '];
    expect(sheet('2027-05-12', { customTasks })).toEqual(line);
    expect(sheet('2027-05-12', { customTasks }, { ahead: 2 })).toEqual(line);
  });

  it('has every turn in that month of a job that comes round again', () => {
    const customTasks = [job('Oil the tools', { due: '2027-05-31', repeat: 'monthly' })];
    expect(sheet('2027-05-12', { customTasks }, { ahead: 1 })).toEqual([
      'Around the plot | Oil the tools | 30 Jun',
    ]);
    const weekly = [job('Feed the worms', { due: '2027-05-03', repeat: 'weekly' })];
    const days = (ahead: number) =>
      sheet('2027-05-12', { customTasks: weekly }, { ahead }).map((line) => line.split(' | ')[2]);
    // Of the turns that went by, one is enough.
    expect(days(0)).toEqual(['late, due by 3 May', '17 May', '24 May', '31 May']);
    expect(days(1)).toEqual(['7 Jun', '14 Jun', '21 Jun', '28 Jun']);
  });

  it('keeps two rounds of one crop apart, and has one line for what has the same days', () => {
    const round = (id: string, from: ISODate, to: ISODate): Planting => ({
      ...planned('lettuce-loose-leaf', '1', { plantOut: { from, to } }),
      id,
      methodId: 'plants',
    });
    const lines = (...plantings: Planting[]) =>
      sheet('2027-04-01', { plantings }).filter((line) => /plant out/i.test(line));
    const first = round('a', '2027-04-03', '2027-04-08');
    expect(lines(first, round('b', '2027-04-20', '2027-04-28'))).toEqual([
      'Bed 1 | Plant out the loose-leaf lettuce | 3 to 8 Apr',
      'Bed 1 | Plant out the loose-leaf lettuce | 20 to 28 Apr',
    ]);
    expect(lines(first, round('b', '2027-04-03', '2027-04-08'))).toHaveLength(1);
  });

  it('ends on the last day on which a sowing is worth doing', () => {
    const plan = { sowIndoors: { from: '2027-04-05', to: '2027-04-28' } };
    const plantings = [{ ...planned('aubergine', '1', plan), methodId: 'indoor-sow' as const }];
    const sowing = (today: ISODate) =>
      sheet(today, { plantings }).filter((line) => /sow/i.test(line));
    expect(sowing('2027-04-02')).toEqual([
      'Indoors | Sow aubergines indoors | 5 to 9 Apr, last chance',
    ]);
    expect(sowing('2027-04-12')).toEqual([
      'Indoors | Sow aubergines indoors | the last good day was 9 Apr',
    ]);
  });

  it('says until when a late sowing is still worth doing, as Today does', () => {
    const plan = { sowIndoors: { from: '2027-03-10', to: '2027-03-24' } };
    const plantings = [{ ...planned('aubergine', '1', plan), methodId: 'indoor-sow' as const }];
    const sowing = (today: ISODate) =>
      sheet(today, { plantings }).filter((line) => /sow/i.test(line));
    expect(sowing('2027-04-02')).toEqual([
      'Indoors | Sow aubergines indoors | late, last chance by 9 Apr',
    ]);
    // Also when that is in the next month, and no longer once it has gone by.
    expect(sowing('2027-03-31')).toEqual([
      'Indoors | Sow aubergines indoors | late, last chance by 9 Apr',
    ]);
    expect(sowing('2027-04-10')).toEqual([
      'Indoors | Sow aubergines indoors | the last good day was 9 Apr',
    ]);
    expect(sowing('2027-03-28')).toEqual([
      'Indoors | Sow aubergines indoors | late, due by 24 Mar',
    ]);
  });

  it('says how deep, where the rows go and what to cover them with', () => {
    const plan = { sowDirect: { from: '2027-04-10', to: '2027-04-24' } };
    const contents: Contents = {
      ...bare,
      ...records({ plantings: [planned('carrot', '1', plan)] }),
      taskStates: [noUpkeep],
    };
    const [month] = sheetMonths('2027-04-02').months;
    if (!month) throw new Error('No such month');
    const howIn = (unit: 'cm' | 'in') =>
      jobSheet(contents, on('2027-04-02'), month, named(contents), unit)
        .flatMap(({ jobs }) => jobs)
        .find(({ title }) => title === 'Sow carrots')?.how;
    expect(howIn('cm')).toEqual([
      expect.stringMatching(
        /^Depth: [\d.]+ cm\. Rows: .* cm from the \w+ side\. In the row: sow thinly, .* Have insect mesh ready to cover them\.$/,
      ),
    ]);
    expect(howIn('in')?.[0]).toMatch(/^Depth: [\d.]+ in\. /);
  });

  it('has a sowing among another crop from the day on which that is large enough', () => {
    const day = '2027-05-10';
    const host = planned('sweetcorn', '1', { sowDirect: { from: day, to: day } });
    const guest: Planting = {
      ...planned('climbing-french-bean', '1', {
        sowDirect: { from: '2027-05-12', to: '2027-05-31' },
      }),
      layout: 'broadcast',
      hostId: 'sweetcorn-1',
    };
    const sowing = (today: ISODate, ahead: number) => {
      const isSown = today > day;
      const plantings = [{ ...host, actual: isSown ? { sowDirect: day } : {} }, guest];
      const { company } =
        placePlantings(records({ plantings }), on(today)).find(
          ({ planting }) => planting.id === guest.id,
        )?.ctx ?? {};
      const lines = sheet(today, { plantings }, { ahead }).filter((line) => /beans/.test(line));
      return { from: company?.from, lines };
    };
    // In May it is too soon for it, whether the sweetcorn is in or still to come.
    for (const [today, ahead] of [
      ['2027-04-20', 1],
      ['2027-05-20', 0],
    ] as const) {
      const may = sowing(today, ahead);
      expect(may.from?.slice(0, 7)).toBe('2027-06');
      expect(may.lines.filter((line) => /sow/i.test(line))).toEqual([]);
      const june = sowing(today, ahead + 1);
      const from = `${Number(june.from?.slice(8))} Jun`;
      expect(june.lines).toContain(`Bed 1 | Sow climbing French beans | ${from}`);
    }
  });

  it('keeps a sowing put off that was put off while it waited', () => {
    const plantings = [
      planned('parsnip', '1', { sowDirect: { from: '2027-04-10', to: '2027-04-24' } }),
    ];
    const key = 'parsnip-1:sowDirect:wait';
    const taskStates = [decided(key, { state: 'snoozed', until: '2027-04-20' })];
    const lines = sheet('2027-04-12', { plantings, taskStates });
    expect(lines).toContain('Bed 1 | Sow parsnips | 20 to 24 Apr');
  });

  it('has a heading for each of two beds with one name', () => {
    const beds = [aBed('1', { name: 'Bed' }), aBed('2', { name: 'Bed' })];
    const customTasks = [job('Dig', { bedId: '1' }), job('Weed', { bedId: '2' })];
    const places = sheet('2027-05-12', { beds, customTasks });
    expect(places).toEqual(['Bed | Dig | ', 'Bed | Weed | ']);
  });

  it('leaves out what is done or turned down, and keeps what was put off for its new day', () => {
    const customTasks = [job('A'), job('B'), job('C', { due: '2027-05-14' }), job('D')];
    const [a, b, c, d] = customTasks.map(({ id, due }) => `custom:${id}${due ? `:${due}` : ''}`);
    const taskStates = [
      decided(a ?? '', {}),
      decided(b ?? '', { state: 'dismissed' }),
      decided(c ?? '', { state: 'snoozed', until: '2027-05-26' }),
      decided(d ?? '', { state: 'snoozed', until: '2027-06-03' }),
    ];
    expect(sheet('2027-05-12', { customTasks, taskStates })).toEqual([
      'Around the plot | C | 26 May',
    ]);
  });

  it('gives the days of a sowing as on a calendar, and does not wait for the weather', () => {
    const plantings = [
      planned('parsnip', '1', { sowDirect: { from: '2027-04-10', to: '2027-04-24' } }),
    ];
    const cold = forecast('2027-04-12', { '2027-04-13': -3 });
    const sowing = (today: ISODate, sky = {}) =>
      sheet(today, { plantings }, sky).filter((line) => /sow/i.test(line));
    expect(sowing('2027-04-02')).toEqual(['Bed 1 | Sow parsnips | 10 to 24 Apr']);
    expect(sowing('2027-04-12', { weather: cold })).toEqual(['Bed 1 | Sow parsnips | by 24 Apr']);
    expect(sowing('2027-03-02', { ahead: 1 })).toEqual(['Bed 1 | Sow parsnips | 10 to 24 Apr']);
  });

  it('has one line for the same job on several trees', () => {
    const trees = [aTree('a'), aTree('b')];
    const lines = sheet('2027-01-04', { trees }).filter((line) => /prune/i.test(line));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('2 Apple trees');
  });

  it('ends in the upkeep of the month, unless it is turned off', () => {
    const month = sheetMonths('2027-01-04').likely;
    const contents = { ...bare, ...records() };
    const of = (taskStates: TaskState[]) =>
      jobSheet({ ...contents, taskStates }, on('2027-01-04'), month, named(contents)).find(
        ({ place }) => place === 'Around the plot',
      );
    expect(of([])?.jobs.length).toBeGreaterThan(0);
    expect(of([noUpkeep])).toBeUndefined();
  });
});
