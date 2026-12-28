import { describe, expect, it } from 'vitest';
import type { RecordOf, RecordTable } from '@/db';
import { aPlanting, leek, tomato } from '@/domain/schedule/test-crops';
import { customJobs } from '@/domain/tasks';
import type { Task } from '@/domain/types';
import { aBed, aPlot, testDb } from '@/test/db';
import {
  bringBack,
  drop,
  finish,
  forgetFrost,
  putOff,
  questionOf,
  rememberFrost,
  saveCustomJob,
  settle,
} from './writes';

const date = '2027-04-10';

const aTask = (over: Partial<Task>): Task => ({
  key: 'a:job',
  kind: 'care',
  title: 'Thin the seedlings',
  window: { from: '2027-04-01', to: '2027-04-14' },
  reasons: [],
  ...over,
});

async function setUp() {
  const on = testDb();
  const rows = async <T extends RecordTable>(table: T) =>
    (await on.db.table<RecordOf<T>, string>(table).toArray()).filter((r) => r.deletedAt === null);
  const { result: plot } = await on.repo.add('plots', aPlot());
  const { result: bed } = await on.repo.add('beds', aBed(plot.id));
  const plant = async (crop: typeof leek) => {
    const { id: _, ...fields } = aPlanting(crop, { plotId: plot.id, bedId: bed.id, actual: {} });
    return (await on.repo.add('plantings', fields)).result;
  };
  const crops = [leek, tomato];
  /** What the screen knows at this moment. */
  const known = async () => ({
    taskStates: await rows('taskStates'),
    library: { crop: (id: string) => crops.find((c) => c.id === id) } as never,
  });
  const undo = (historyId: number | null) => on.repo.undo({ historyId: historyId ?? -1 });
  return { on, rows, bed, plant, known, undo };
}

describe('a job that is done', () => {
  it('becomes a stage in the life of the planting', async () => {
    const { on, rows, plant, known, undo } = await setUp();
    const planting = await plant(tomato);
    const sow = aTask({ plantingId: planting.id, action: { stage: 'sowIndoors' } });
    const step = await finish('Done', [sow], date, await known(), {}, on);
    expect((await rows('plantings'))[0]?.actual).toEqual({ sowIndoors: date });
    expect(await rows('taskStates')).toEqual([]);
    expect(await undo(step)).toMatchObject({ ok: true });
    expect((await rows('plantings'))[0]?.actual).toEqual({});
  });

  it('is written down as done to the bed, with the answer it asked for and no other', async () => {
    const { on, rows, bed, known } = await setUp();
    const answers = { mulch: 'straw', ph: 6.4 } as const;
    const soil = (amendment: 'mulch' | 'ph-test' | 'manure') =>
      aTask({ key: amendment, kind: 'condition', bedId: bed.id, action: { amendment } });
    const jobs = [soil('mulch'), soil('ph-test'), soil('manure')];
    await finish('Done', jobs, date, await known(), answers, on);
    const made = (await rows('amendments')).map(({ kind, mulch, ph }) => ({ kind, mulch, ph }));
    expect(made).toHaveLength(3);
    expect(made).toEqual(
      expect.arrayContaining([
        { kind: 'mulch', mulch: 'straw', ph: undefined },
        { kind: 'ph-test', mulch: undefined, ph: 6.4 },
        { kind: 'manure', mulch: undefined, ph: undefined },
      ]),
    );
    expect(jobs.map(questionOf)).toEqual(['mulch', 'ph', null]);
  });

  it('covers the bed, and is not asked for again when the cover comes off', async () => {
    const { on, rows, bed, known, undo } = await setUp();
    const job = aTask({ kind: 'protect', bedId: bed.id, action: { cover: 'fleece' } });
    const step = await finish('Done', [job], date, await known(), {}, on);
    expect(await rows('amendments')).toMatchObject([{ kind: 'covered', cover: 'fleece', date }]);
    expect((await rows('beds'))[0]?.cover).toBe('fleece');
    expect(await rows('taskStates')).toMatchObject([{ taskKey: job.key, state: 'done' }]);

    await undo(step);
    expect((await rows('beds'))[0]?.cover).toBe('open');
    expect(await rows('amendments')).toEqual([]);
  });

  it('is only ticked off when there is nothing else to write down', async () => {
    const { on, rows, known } = await setUp();
    await finish('Done', [aTask({})], date, await known(), {}, on);
    expect(await rows('taskStates')).toMatchObject([
      { taskKey: 'a:job', state: 'done', doneAt: date },
    ]);
  });

  it('is one step for all the places it was done in', async () => {
    const { on, rows, known, undo } = await setUp();
    const jobs = [aTask({ key: 'a' }), aTask({ key: 'b' }), aTask({ key: 'c' })];
    const step = await finish('Done', jobs, date, await known(), {}, on);
    expect(await rows('taskStates')).toHaveLength(3);
    await undo(step);
    expect(await rows('taskStates')).toEqual([]);
  });
});

describe('a job that is not done', () => {
  it('has one record, with the latest word on it', async () => {
    const { on, rows, known } = await setUp();
    await putOff('Later', [aTask({})], '2027-04-17', await known(), on);
    expect(await rows('taskStates')).toMatchObject([{ state: 'snoozed', until: '2027-04-17' }]);
    await drop('Not needed', [aTask({})], await known(), on);
    const [row, ...others] = await rows('taskStates');
    expect(row).toMatchObject({ taskKey: 'a:job', state: 'dismissed' });
    expect(row?.until).toBeUndefined();
    expect(others).toEqual([]);
  });

  it('is a warning that has been dealt with', async () => {
    const { on, rows, known } = await setUp();
    await settle('Covered', 'alert:frost:2027-05-13', date, await known(), on);
    expect(await rows('taskStates')).toMatchObject([
      { taskKey: 'alert:frost:2027-05-13', state: 'done', doneAt: date },
    ]);
  });
});

describe('a job that is wanted back', () => {
  it('is as if nothing had been said of it, also when two devices had their say', async () => {
    const { on, rows, known, undo } = await setUp();
    const job = { key: 'month:clean-tools' };
    await drop('Hidden', [job, { key: 'month' }], await known(), on);
    // Another phone wrote a row of its own before the two were brought together.
    await on.repo.add('taskStates', { taskKey: job.key, state: 'snoozed', until: '2027-06-01' });
    const step = await bringBack('Shown again', job.key, await known(), on);
    expect((await rows('taskStates')).map((row) => row.taskKey)).toEqual(['month']);
    expect(await undo(step)).toMatchObject({ ok: true });
    expect(await rows('taskStates')).toHaveLength(3);
  });

  it('can be gone already', async () => {
    const { on, rows, known } = await setUp();
    await drop('Hidden', [{ key: 'month' }], await known(), on);
    const before = await known();
    await bringBack('Shown', 'month', before, on);
    await bringBack('Shown', 'month', before, on);
    expect(await rows('taskStates')).toEqual([]);
  });
});

describe('jobs of my own', () => {
  it('are written down, changed and done, and those that repeat come round again', async () => {
    const { on, rows, known } = await setUp();
    const fields = { title: 'Pay the rent', due: '2027-04-08', repeat: 'yearly' } as const;
    await saveCustomJob('Added', fields, undefined, on);
    const [row] = await rows('customTasks');
    await saveCustomJob('Changed', { ...fields, title: 'Pay the allotment rent' }, row?.id, on);

    const jobs = customJobs(await rows('customTasks'), date);
    expect(jobs.map((job) => job.title)).toEqual(['Pay the allotment rent']);
    await finish('Done', jobs, date, await known(), {}, on);
    expect(await rows('customTasks')).toMatchObject([
      { due: '2028-04-08', firstDue: '2027-04-08', doneAt: date },
    ]);
    expect(await rows('taskStates')).toEqual([]);
  });

  it('are deleted when they are not needed, and come back with undo', async () => {
    const { on, rows, known, undo } = await setUp();
    await saveCustomJob('Added', { title: 'Mend the gate' }, undefined, on);
    const jobs = customJobs(await rows('customTasks'), date);
    const step = await drop('Deleted', jobs, await known(), on);
    expect(await rows('customTasks')).toEqual([]);
    await undo(step);
    expect(await rows('customTasks')).toMatchObject([{ title: 'Mend the gate' }]);
  });

  it('lose a field that was emptied', async () => {
    const { on, rows, bed } = await setUp();
    const full = { title: 'Weed', due: date, repeat: 'weekly', bedId: bed.id } as const;
    await saveCustomJob('Added', full, undefined, on);
    const [row] = await rows('customTasks');
    const changed = { title: 'Weed', due: undefined, repeat: undefined, bedId: undefined };
    await saveCustomJob('Changed', changed, row?.id, on);
    const [now] = await rows('customTasks');
    expect([now?.due, now?.repeat, now?.bedId]).toEqual([undefined, undefined, undefined]);
  });
});

describe('the frosts that were seen', () => {
  it('are kept only if they were compared with what is remembered', async () => {
    const on = testDb();
    const kept = () => on.repo.getSetting('frostSeen');
    const first = { plotAt: 1, forecastAt: 2, until: '2027-05-19', nights: [], shift: null };
    const second = { ...first, forecastAt: 3 };
    const third = { ...first, forecastAt: 4 };
    await rememberFrost(first, null, on);
    // Two tabs at the same time, and one that had not heard of the first look.
    await Promise.all([
      rememberFrost(third, null, on),
      rememberFrost(second, await kept(), on),
      rememberFrost(third, first, on),
    ]);
    expect(await kept()).toEqual(second);
    await rememberFrost(third, second, on);
    expect(await kept()).toEqual(third);
  });
});

describe('a frost that was dealt with', () => {
  it('is one step for all its plants, and is forgotten without one', async () => {
    const { on, rows, known, undo } = await setUp();
    const keys = ['alert:frost:2027-05-13:a', 'alert:frost:2027-05-13:b'];
    const stored = async () => (await rows('taskStates')).map((row) => row.taskKey).sort();
    const step = await settle('Covered', keys, date, await known(), on);
    expect(await stored()).toEqual(keys);
    await undo(step);
    expect(await stored()).toEqual([]);

    await settle('Covered', keys, date, await known(), on);
    const steps = await on.db.editHistory.count();
    await forgetFrost(['alert:frost:2027-05-13:a'], await known(), on);
    expect(await stored()).toEqual(['alert:frost:2027-05-13:b']);
    expect(await on.db.editHistory.count()).toBe(steps);
  });
});
