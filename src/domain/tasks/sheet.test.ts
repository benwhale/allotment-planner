import { describe, expect, it } from 'vitest';
import type { CustomTask, ISODate, Planting, TaskState } from '../types';
import type { PlotContents } from './plot-contents';
import { jobSheet, sheetMonths } from './sheet';
import { aBed, aRow, aTree, forecast, namesOf, outlook, records } from './test-plot';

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

type Contents = PlotContents & { customTasks: readonly CustomTask[] };

/** What the sheet says, a line for each job: 'Bed 2 | Dig | by 4 May'. */
function sheet(
  today: ISODate,
  over: Partial<Contents>,
  { ahead = 0, ...sky }: { ahead?: number; weather?: ReturnType<typeof forecast> } = {},
): string[] {
  const contents: Contents = {
    ...records(),
    plot: { ground: 'grass', createdAt: 0, defaults: { wateringMethod: 'can', canLitres: 10 } },
    areas: [],
    structures: [],
    seedPackets: [],
    growItems: [],
    taskStates: [],
    ...over,
  } as Contents;
  const month = sheetMonths(today).months[ahead];
  if (!month) throw new Error('No such month');
  const states = [noUpkeep, ...contents.taskStates];
  const places = jobSheet(
    { ...contents, taskStates: states },
    outlook({ today, ...sky }),
    month,
    namesOf(contents),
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

  it('has the turn of that month for a job that comes round again', () => {
    const customTasks = [job('Oil the tools', { due: '2027-05-31', repeat: 'monthly' })];
    expect(sheet('2027-05-12', { customTasks }, { ahead: 1 })).toEqual([
      'Around the plot | Oil the tools | 30 Jun',
    ]);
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
    const contents = {
      ...records(),
      plot: { ground: 'grass', createdAt: 0, defaults: { wateringMethod: 'can', canLitres: 10 } },
      areas: [],
      structures: [],
      seedPackets: [],
      growItems: [],
      taskStates: [],
    } as unknown as Contents;
    const of = (taskStates: TaskState[]) =>
      jobSheet(
        { ...contents, taskStates },
        outlook({ today: '2027-01-04' }),
        month,
        namesOf(contents),
      ).find(({ place }) => place === 'Around the plot');
    expect(of([])?.jobs.length).toBeGreaterThan(0);
    expect(of([noUpkeep])).toBeUndefined();
  });
});
