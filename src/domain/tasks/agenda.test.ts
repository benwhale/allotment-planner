import { describe, expect, it } from 'vitest';
import { addDays } from '../dates';
import { leek, lettuce, parsnip, strawberry, tomato } from '../schedule/test-crops';
import type { Crop, Task, TaskState } from '../types';
import { agenda, comesUpOn, type JobLists, laterDays, shortList } from './agenda';
import type { PlotNames } from './names';

const today = '2027-05-12';
const crops: Record<string, Crop> = { leek, lettuce, parsnip, strawberry, tomato };

/** A planting is called by its crop and a number: 'tomato-1'. */
const names: PlotNames = {
  bed: (id) => `Bed ${id}`,
  tree: (id) => id,
  crop: ({ plantingId }) => crops[plantingId?.split('-')[0] ?? ''],
};

const task = (key: string, from: string, to: string, over: Partial<Task> = {}): Task => ({
  key,
  kind: 'care',
  title: key,
  window: { from, to },
  reasons: [],
  ...over,
});

let count = 0;
const decided = (taskKey: string, over: Partial<TaskState>): TaskState => ({
  id: `state-${++count}`,
  createdAt: count,
  updatedAt: count,
  deletedAt: null,
  rev: 1,
  taskKey,
  state: 'done',
  ...over,
});

const day = (tasks: Task[], states: TaskState[] = []) => agenda(tasks, states, today, names);
const ids = (lists: JobLists) => ({
  overdue: lists.overdue.map((job) => job.id),
  today: lists.today.map((job) => job.id),
  week: lists.week.map((job) => job.id),
});

describe('a cover against pests', () => {
  const mesh = task('leek-1:protect:mesh', '2027-05-01', '2027-05-20', { plantingId: 'leek-1' });
  const listed = (states: TaskState[]) => day([mesh], states).today.length;

  it('is not asked for as a job once the warning about it has been answered', () => {
    const warning = 'alert:cover:2027-05-01:leek-moth';
    expect(listed([])).toBe(1);
    expect(listed([decided(`${warning}:leek-1`, {})])).toBe(0);
    expect(listed([decided(`${warning}:leek-1`, { state: 'dismissed' })])).toBe(0);
    expect(listed([decided(`${warning}:leek-1`, { state: 'snoozed' })])).toBe(1);
    expect(listed([decided(`${warning}:leek-2`, {})])).toBe(1);
  });
});

describe('which list a job is in', () => {
  it('goes by its window', () => {
    const jobs = [
      task('past', '2027-05-01', '2027-05-11'),
      task('last day', '2027-05-01', '2027-05-12'),
      task('first day', '2027-05-12', '2027-06-30'),
      task('tomorrow', '2027-05-13', '2027-05-20'),
      task('in a week', '2027-05-19', '2027-05-20'),
      task('later', '2027-05-20', '2027-05-30'),
    ];
    expect(ids(day(jobs))).toEqual({
      overdue: ['past'],
      today: ['last day', 'first day'],
      week: ['tomorrow', 'in a week'],
    });
  });

  it('knows what comes next, and when: this week if there is anything, or else later', () => {
    const [soon, later] = [
      task('soon', '2027-05-15', '2027-05-20'),
      task('later', '2027-08-01', '2027-08-30'),
    ];
    const waiting = task('waiting', '2027-05-13', '2027-05-20', { kind: 'wait' });
    const late = task('late', '2027-05-01', '2027-05-08');
    const next = (...args: Parameters<typeof day>) => {
      const found = day(...args).next;
      return found && [found.task.key, found.from];
    };
    expect(next([later, soon, waiting])).toEqual(['soon', '2027-05-15']);
    expect(next([later])).toEqual(['later', '2027-08-01']);
    expect(next([task('now', '2027-05-01', '2027-05-20')])).toBeNull();
    // Something that was put off comes on the day that the user chose.
    const putOff = decided('late', { state: 'snoozed', until: '2027-05-26' });
    expect(next([late], [putOff])).toEqual(['late', '2027-05-26']);
  });

  it('keeps a list of the user’s own jobs that are further ahead', () => {
    const own = (key: string, due: string) => task(key, due, due, { kind: 'custom' });
    const jobs = [
      own('rent', '2028-04-08'),
      own('seed potatoes', '2027-05-20'),
      own('in a week', '2027-05-19'),
      task('prune', '2027-07-01', '2027-07-31'),
    ];
    const { later, week } = day(jobs);
    expect(later.map((job) => job.id)).toEqual(['seed potatoes', 'rent']);
    expect(week.map((job) => job.id)).toEqual(['in a week']);
    // One that was put off for longer than a week is there too.
    const putOff = decided('in a week', { state: 'snoozed', until: '2027-05-26' });
    expect(day(jobs, [putOff]).later.map((job) => job.id)).toEqual([
      'seed potatoes',
      'in a week',
      'rent',
    ]);
  });

  it('knows the day on which a job comes up', () => {
    const due = '2027-06-20';
    const on = (today: string) =>
      agenda([task('own', due, due, { kind: 'custom' })], [], today, names).week.length;
    expect([on(addDays(comesUpOn(due), -1)), on(comesUpOn(due))]).toEqual([0, 1]);
  });

  it('puts what has the least time left first, and what can still be put right', () => {
    const jobs = [
      task('six weeks late', '2027-03-20', '2027-03-31'),
      task('a day late', '2027-05-01', '2027-05-11'),
      task('until June', '2027-05-01', '2027-06-30'),
      task('until Friday', '2027-05-10', '2027-05-14'),
      task('from Sunday', '2027-05-16', '2027-05-20'),
      task('from Friday', '2027-05-14', '2027-06-20'),
    ];
    expect(ids(day(jobs))).toEqual({
      overdue: ['a day late', 'six weeks late'],
      today: ['until Friday', 'until June'],
      week: ['from Friday', 'from Sunday'],
    });
  });

  it('keeps a job that has to wait out of today, and puts it first in the week', () => {
    const jobs = [
      task('tomorrow', '2027-05-13', '2027-05-20'),
      task('wait', '2027-05-01', '2027-05-10', { kind: 'wait' }),
    ];
    expect(ids(day(jobs))).toEqual({ overdue: [], today: [], week: ['wait', 'tomorrow'] });
  });
});

describe('what the user has decided', () => {
  const job = task('job', '2027-05-01', '2027-05-14');

  it('leaves out what is done or not needed', () => {
    for (const state of ['done', 'dismissed'] as const) {
      expect(ids(day([job], [decided('job', { state })])).today).toEqual([]);
    }
  });

  it('shows a job that was put off as coming, until its day', () => {
    const until = (date: string) =>
      ids(day([job], [decided('job', { state: 'snoozed', until: date })]));
    expect(until('2027-05-13')).toMatchObject({ today: [], week: ['job'] });
    expect(until('2027-06-13')).toMatchObject({ today: [], week: [] });
    expect(until('2027-05-12')).toMatchObject({ today: ['job'], week: [] });
    const [week] = day([job], [decided('job', { state: 'snoozed', until: '2027-05-13' })]).week;
    expect(week?.window.from).toBe('2027-05-13');
  });

  it('never brings a job forward by putting it off', () => {
    const later = task('later', '2027-05-30', '2027-06-14');
    const states = [decided('later', { state: 'snoozed', until: '2027-05-13' })];
    expect(day([later], states).next?.from).toBe('2027-05-30');
  });

  it('goes by the latest of several decisions', () => {
    const snoozed = decided('job', { state: 'snoozed', until: '2027-05-10' });
    const done = decided('job', { state: 'done' });
    expect(ids(day([job], [done, snoozed])).today).toEqual([]);
    expect(ids(day([job], [snoozed, { ...done, updatedAt: 0 }])).today).toEqual(['job']);
  });
});

describe('harvests', () => {
  const picking = (key: string, to: string, plantingId: string, over: Partial<Task> = {}) =>
    task(key, '2027-05-01', to, { kind: 'harvest', plantingId, ...over });

  it('stand apart from the jobs, with what cannot wait first', () => {
    const jobs = [
      picking('leeks', '2027-05-20', 'leek-1'),
      picking('tomatoes', '2027-08-30', 'tomato-1'),
      picking('strawberries', '2027-07-10', 'strawberry-1'),
    ];
    const { harvest, today: due } = day(jobs);
    expect(harvest.map((t) => t.key)).toEqual(['strawberries', 'tomatoes', 'leeks']);
    expect(due).toEqual([]);
  });

  it('are a job for the week until they are ready', () => {
    const soon = task('beans', '2027-05-15', '2027-06-15', { kind: 'harvest' });
    expect(ids(day([soon])).week).toEqual(['beans']);
    expect(day([soon]).harvest).toEqual([]);
  });

  it('are dropped after their season, unless lifting the last is what clears the ground', () => {
    const jobs = [
      picking('spears', '2027-05-11', 'lettuce-1', { action: { stage: 'firstHarvest' } }),
      picking('last roots', '2027-05-11', 'parsnip-1', { action: { stage: 'lastHarvest' } }),
    ];
    expect(day(jobs).harvest).toEqual([]);
    expect(ids(day(jobs)).overdue).toEqual(['last roots']);
  });
});

describe('jobs that are alike', () => {
  const cover = (bed: string, to: string) =>
    task(`cover ${bed}`, '2027-05-01', to, {
      kind: 'condition',
      title: `Cover Bed ${bed} for the winter`,
      bedId: bed,
    });

  it('are one row for the same soil job in several beds, which runs out with the first', () => {
    const { today: rows } = day([cover('2', '2027-06-30'), cover('3', '2027-05-31')]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.tasks.map((t) => t.key)).toEqual(['cover 3', 'cover 2']);
    expect(rows[0]?.window).toEqual({ from: '2027-05-01', to: '2027-05-31' });
  });

  it('are one row for the same crop, and for trees of any kind', () => {
    const care = (key: string, title: string, over: Partial<Task>) =>
      task(key, '2027-05-01', '2027-05-31', { title, ...over });
    const rows = day([
      care('a', 'Water in dry spells', { plantingId: 'tomato-1', bedId: '1' }),
      care('b', 'Water in dry spells', { plantingId: 'tomato-2', bedId: '2' }),
      care('c', 'Water in dry spells', { plantingId: 'lettuce-1', bedId: '3' }),
      care('d', 'Thin the fruit', { kind: 'tree-care', treeId: 'apple' }),
      care('e', 'Thin the fruit', { kind: 'tree-care', treeId: 'plum' }),
    ]).today;
    expect(rows.map((job) => job.tasks.map((t) => t.key))).toEqual([['a', 'b'], ['c'], ['d', 'e']]);
  });

  it('keeps the jobs that the user wrote apart', () => {
    const own = (key: string) =>
      task(key, today, today, { kind: 'custom', title: 'Strim the path' });
    expect(ids(day([own('one'), own('two')])).today).toEqual(['one', 'two']);
  });
});

describe('the short list', () => {
  const jobs = (count: number, from: string, to: string, name: string) =>
    Array.from({ length: count }, (_, i) => task(`${name} ${i}`, from, to));
  const listed = (late: number, now: number, soon: number) => {
    const {
      overdue,
      today: due,
      week,
      more,
    } = shortList(
      day([
        ...jobs(late, '2027-04-01', '2027-04-10', 'late'),
        ...jobs(now, '2027-05-01', '2027-05-31', 'now'),
        ...jobs(soon, '2027-05-14', '2027-05-31', 'soon'),
      ]),
    );
    return [overdue.length, due.length, week.length, more];
  };

  it('shows five, and says how many more there are', () => {
    expect(listed(1, 3, 6)).toEqual([1, 3, 1, 5]);
    expect(listed(0, 12, 0)).toEqual([0, 5, 0, 7]);
  });

  it('shows six when there are no more than that', () => {
    expect(listed(2, 3, 1)).toEqual([2, 3, 1, 0]);
  });

  it('counts the user’s own jobs that are further ahead, and does not show them at first', () => {
    const own = task('own', '2027-08-01', '2027-08-01', { kind: 'custom' });
    const few = shortList(day([...jobs(2, '2027-05-01', '2027-05-31', 'now'), own]));
    expect([few.today.length, few.later, few.more]).toEqual([2, [], 1]);
    const many = shortList(day([...jobs(9, '2027-05-01', '2027-05-31', 'now'), own]));
    expect([many.today.length, many.later, many.more]).toEqual([5, [], 5]);
  });

  it('always has the thinning among the first few, without a longer list', () => {
    const thin = (n: number, from: string, to: string) => {
      const plantingId = ['lettuce', 'parsnip', 'leek'][n] ?? '';
      return task(`${plantingId}:care:thin-the-seedlings`, from, to, { plantingId });
    };
    const shown = (tasks: Task[]) => {
      const { overdue, today: due, week, more } = shortList(day(tasks));
      return [overdue, due, week].map((l) => l.map((job) => job.id)).concat([[String(more)]]);
    };
    const busy = jobs(8, '2027-05-01', '2027-05-20', 'now');
    const now = (n: number) => busy.slice(0, n).map((t) => t.key);
    // It runs out after all the others, so it would have come last.
    expect(shown([...busy, thin(0, '2027-05-10', '2027-05-25')])).toEqual([
      [],
      [...now(4), 'lettuce:care:thin-the-seedlings'],
      [],
      ['4'],
    ]);
    // Three weeks late, behind newer ones.
    const late = jobs(6, '2027-05-01', '2027-05-10', 'late');
    expect(shown([...late, ...busy, thin(1, '2027-04-11', '2027-04-21')])).toEqual([
      ['late 5', 'late 4', 'parsnip:care:thin-the-seedlings'],
      now(2),
      [],
      ['10'],
    ]);
    // With a lot to thin there is still room for the rest.
    const lots = [0, 1, 2].map((n) => thin(n, '2027-05-10', '2027-05-25'));
    expect(shown([...busy, ...lots])[1]).toEqual([
      ...now(3),
      'lettuce:care:thin-the-seedlings',
      'parsnip:care:thin-the-seedlings',
    ]);
    // Two in all, and not two that are late and two more.
    const lateToThin = [0, 1].map((n) => thin(n, '2027-04-11', '2027-04-21'));
    const both = shown([...late, ...busy, ...lateToThin, thin(2, '2027-05-10', '2027-05-25')]);
    expect(both.flat().filter((id) => id.includes(':thin-'))).toHaveLength(2);
    expect(both[1]).toEqual(now(2));
  });

  it('leaves room for today, however much is late', () => {
    expect(listed(4, 5, 2)).toEqual([3, 2, 0, 6]);
    // So many are gone through in one go, and not one by one.
    expect(listed(5, 0, 0)).toEqual([3, 0, 0, 2]);
    expect(listed(20, 5, 2)).toEqual([3, 2, 0, 22]);
    expect(listed(20, 0, 2)).toEqual([3, 0, 2, 17]);
  });
});

describe('laterDays', () => {
  const untils = (from: string) => laterDays(from).map(({ label, until }) => [label, until]);

  it('offers the weekend, when most people have time for the plot', () => {
    // 12 May 2027 is a Wednesday.
    expect(untils('2027-05-12')).toEqual([
      ['Tomorrow', '2027-05-13'],
      ['On Saturday', '2027-05-15'],
      ['In a week', '2027-05-19'],
      ['In two weeks', '2027-05-26'],
    ]);
  });

  it('offers only days that make a difference to a job that is still to come', () => {
    const labels = (from: string) => laterDays('2027-05-12', { from }).map(({ label }) => label);
    expect(labels('2027-05-01')).toEqual(['Tomorrow', 'On Saturday', 'In a week', 'In two weeks']);
    expect(labels('2027-05-13')).toEqual(['On Saturday', 'In a week', 'In two weeks']);
    expect(labels('2027-05-18')).toEqual(['In a week', 'In two weeks']);
    expect(labels('2027-05-26')).toEqual([]);
  });

  it('does not offer the same day twice, nor today', () => {
    const labels = (from: string) => laterDays(from).map(({ label }) => label);
    expect(labels('2027-05-14')).toEqual(['Tomorrow', 'In a week', 'In two weeks']); // Friday
    expect(labels('2027-05-15')).toEqual(['Tomorrow', 'In a week', 'In two weeks']); // Saturday
    expect(labels('2027-05-16')).toContain('On Saturday');
  });
});

describe('a last chance', () => {
  const sow = (key: string, lastChance: string, to = '2027-05-10') =>
    task(key, '2027-04-10', to, { kind: 'sow-direct', lastChance });

  it('comes before everything else from ten days before it, the soonest first', () => {
    const late = task('late', '2027-04-01', '2027-05-01');
    const [a, b, far] = [
      sow('parsnip-1', '2027-05-22'),
      sow('leek-1', '2027-05-14'),
      sow('lettuce-1', '2027-05-23'),
    ];
    const lists = day([late, a, b, far]);
    expect(lists.closing.map(({ id, lastChance }) => [id, lastChance])).toEqual([
      ['leek-1', '2027-05-14'],
      ['parsnip-1', '2027-05-22'],
    ]);
    expect(ids(lists).overdue).toEqual(expect.arrayContaining(['late', 'lettuce-1']));
  });

  it('comes for a job that waits for the weather as well', () => {
    const wait = { ...sow('parsnip-1', '2027-05-14'), kind: 'wait' as const };
    const { closing, week } = day([wait]);
    expect(week).toEqual([]);
    expect(closing.map(({ lastChance }) => lastChance)).toEqual(['2027-05-14']);
  });

  it('is never cut from the short list', () => {
    const many = Array.from({ length: 8 }, (_, i) => task(`t${i}`, '2027-04-01', '2027-05-01'));
    const { closing } = shortList(day([...many, sow('parsnip-1', '2027-05-14')]));
    expect(closing).toHaveLength(1);
  });

  it('cannot be put off beyond it', () => {
    const untils = laterDays(today, undefined, '2027-05-15').map(({ until }) => until);
    expect(untils).toEqual(['2027-05-13', '2027-05-15']);
    expect(laterDays(today, undefined, today)).toEqual([]);
  });
});
