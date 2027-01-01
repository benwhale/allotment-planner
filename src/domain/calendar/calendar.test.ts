import { describe, expect, it } from 'vitest';
import { builtInCatalogue as library } from '../../data/crops';
import { addDays, daysBetween } from '../dates';
import { aPlanting, leek } from '../schedule/test-crops';
import { placePlantings, plotTasks } from '../tasks';
import { aRow, aTree, namesOf, outlook, records } from '../tasks/test-plot';
import type { Crop, CustomTask, Planting, Task, TaskState } from '../types';
import {
  calendarFile,
  type VisitChoice,
  type VisitInput,
  visitLines,
  visitsAhead,
  visitTitle,
  yearOfTasks,
} from '.';

const today = '2027-01-01'; // a Friday
const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
const names = namesOf(records());
const saturday: VisitChoice = { weekday: 5, hour: 9, jobs: 'all' };

const job = (key: string, from: string, to: string, over: Partial<Task> = {}): Task => ({
  key,
  kind: 'sow-direct',
  title: `Sow ${key}`,
  window: { from, to },
  bedId: '1',
  reasons: [],
  ...over,
});
const input = (tasks: Task[], over: Partial<VisitInput> = {}): VisitInput => ({
  tasks,
  states: [],
  customTasks: [],
  names,
  today,
  hour: 12,
  ...over,
});
/** The days on which each job is named. */
const daysFor = (given: VisitInput, choice = saturday) =>
  visitsAhead(given, choice).map(({ date, jobs }) => [
    date,
    ...jobs.flatMap((j) => j.tasks.map((t) => t.key)),
  ]);
const decision = (taskKey: string, over: Partial<TaskState>): TaskState => ({
  ...meta,
  id: taskKey,
  taskKey,
  state: 'done',
  ...over,
});

describe('visitsAhead', () => {
  it('names a job on the first visit on which it can be done, and leaves out empty weeks', () => {
    const tasks = [
      job('peas', '2027-03-01', '2027-03-31'),
      job('late', '2026-12-01', '2026-12-20'),
    ];
    expect(daysFor(input(tasks))).toEqual([
      ['2027-01-02', 'late'],
      ['2027-03-06', 'peas'],
    ]);
  });

  it('goes back to the visit before when the next one is too late', () => {
    // From a Sunday to a Wednesday.
    expect(daysFor(input([job('peas', '2027-03-07', '2027-03-10')]))).toEqual([
      ['2027-03-06', 'peas'],
    ]);
  });

  it('reminds once more before the last chance, and says so', () => {
    const peas = job('peas', '2027-03-01', '2027-04-30', { lastChance: '2027-05-12' });
    const visits = visitsAhead(input([peas]), saturday);
    expect(visits.map((visit) => visit.date)).toEqual(['2027-03-06', '2027-05-08']);
    expect(visits.map((visit) => visitLines(visit, names)[0])).toEqual([
      expect.not.stringContaining('last chance'),
      expect.stringContaining('last chance, by Wed 12 May'),
    ]);
    // Whoever has sown them by then can tell that it is not for them.
    expect(visits.map((visit) => visitTitle(visit, names))).toEqual([
      'Allotment: sow peas',
      'Allotment: last chance to sow peas',
    ]);
  });

  it('leaves out what is settled, asked, or hangs on the weather, and waits with what was put off', () => {
    const tasks = [
      job('done', '2027-01-01', '2027-02-01'),
      job('put-off', '2027-01-01', '2027-02-01'),
      job('crop:over', '2027-01-01', '2027-02-01'),
      job('crop:missed', '2027-01-01', '2027-02-01'),
      job('water', '2027-01-01', '2027-02-01', { kind: 'water' }),
      job('frost', '2027-01-01', '2027-02-01', { kind: 'care', title: 'Protect from frost' }),
      job('eaten', '2026-10-01', '2026-11-01', { kind: 'harvest' }),
    ];
    const states = [
      decision('done', {}),
      decision('put-off', { state: 'snoozed', until: '2027-01-15' }),
    ];
    expect(daysFor(input(tasks, { states }))).toEqual([['2027-01-16', 'put-off']]);
  });

  it('leaves out what no visit is in time for', () => {
    const window = ['2026-11-01', '2026-12-10'] as const;
    const over = job('over', ...window, { lastChance: '2026-12-20' });
    // Tomorrow is Saturday, but a visit on Thursdays is too late.
    const soon = job('soon', ...window, { lastChance: '2027-01-04' });
    expect(daysFor(input([over, soon]))).toEqual([['2027-01-02', 'soon']]);
    expect(daysFor(input([over, soon]), { ...saturday, weekday: 3 })).toEqual([]);
    // Nor is there anything to pick of what was never sown.
    const pick = job('pick', '2027-05-01', '2027-06-01', { kind: 'harvest', plantingId: 'p' });
    expect(daysFor(input([{ ...over, plantingId: 'p' }, pick]))).toEqual([]);
  });

  it('sets no last day for a job that has none', () => {
    const row: CustomTask = { ...meta, id: 'c', title: 'Mend the roof' };
    const tasks = plotTasks(records({ beds: [], customTasks: [row] }), outlook({ today }));
    const [visit] = visitsAhead(input(tasks, { customTasks: [row] }), saturday);
    expect(visit && visitLines(visit, names)).toEqual(['Mend the roof. Any time.']);
  });

  it('has a late job that repeats once on a visit', () => {
    const row: CustomTask = {
      ...meta,
      id: 'c',
      title: 'Strim',
      due: '2026-12-27',
      repeat: 'weekly',
    };
    const tasks = plotTasks(records({ beds: [], customTasks: [row] }), outlook({ today }));
    const days = daysFor(input(tasks, { customTasks: [row] }));
    expect(days[0]).toEqual(['2027-01-02', 'custom:c:2026-12-27']);
    expect(days.every((day) => day.length === 2)).toBe(true);
  });

  it('puts off what was put off while it waited for the weather', () => {
    const states = [decision('p:plantOut:wait', { state: 'snoozed', until: '2027-06-05' })];
    const before = decision('p:plantOut', { state: 'snoozed', until: '2027-05-25', updatedAt: -1 });
    states.push(before);
    const out = job('p:plantOut', '2027-05-20', '2027-06-20', { kind: 'plant-out' });
    expect(daysFor(input([out], { states }))).toEqual([['2027-06-05', 'p:plantOut']]);
  });

  it('plants out a week after hardening off starts, at the soonest', () => {
    const of = { plantingId: 'p' };
    const tasks = [
      job('out', '2027-04-01', '2027-04-30', { ...of, kind: 'plant-out' }),
      job('harden', '2027-03-28', '2027-04-02', { ...of, kind: 'harden-off' }),
    ];
    expect(daysFor(input(tasks))).toEqual([
      ['2027-03-27', 'harden'],
      ['2027-04-03', 'out'],
    ]);
    const late = tasks.map((task) => ({
      ...task,
      window: { from: '2026-12-20', to: '2027-01-20' },
    }));
    expect(daysFor(input(late))).toEqual([
      ['2027-01-02', 'harden'],
      ['2027-01-09', 'out'],
    ]);
  });

  it('says what to have ready for what goes into the ground', () => {
    const reasons: Task['reasons'] = [
      { kind: 'season', note: 'Best done in May here' },
      { kind: 'text', text: 'Have insect mesh ready to cover them' },
    ];
    const [visit] = visitsAhead(
      input([job('kale', '2027-05-01', '2027-05-20', { reasons })]),
      saturday,
    );
    expect(visit && visitLines(visit, names)[0]).toContain('Have insect mesh ready to cover them.');
  });

  it('says how deep, for each place where that differs', () => {
    const beds = ['1', '2'].map((bedId) =>
      job(`kale-${bedId}`, '2027-05-01', '2027-05-20', { bedId, title: 'Sow kale' }),
    );
    const [visit] = visitsAhead(input(beds), saturday);
    if (!visit) throw new Error('No visit');
    expect(visitLines(visit, names, () => 'Depth: 1 cm.')[0]).toMatch(/ Depth: 1 cm\.$/);
    const apart = visitLines(visit, names, ({ bedId }) => `Depth: ${bedId} cm.`)[0];
    expect(apart).toContain(
      `For ${names.bed('1')}, depth: 1 cm. For ${names.bed('2')}, depth: 2 cm.`,
    );
  });

  it('names repeat sowings of one crop once in the title', () => {
    const sowing = (n: number) =>
      job(`lettuce-${n}`, '2027-05-01', `2027-05-${10 + n}`, { title: `Sow lettuce, sowing ${n}` });
    const others = ['peas', 'kale', 'beet'].map((crop) => job(crop, '2027-05-01', '2027-05-25'));
    const [visit] = visitsAhead(input([sowing(2), sowing(3), ...others]), saturday);
    expect(visit && visitTitle(visit, names)).toBe('Allotment: sow lettuce, sow peas and 2 more');
  });

  it('has a sowing among another crop from the day on which the sheet for the shed has it', () => {
    const row = (cropId: string, over: Partial<Planting>) =>
      aRow(aPlanting(library.crop(cropId) as Crop, { id: cropId, bedId: '1', ...over }));
    const corn = row('sweetcorn', { methodId: 'indoor-sow', actual: { plantOut: '2027-06-01' } });
    const beans = row('runner-bean', {
      methodId: 'direct-sow',
      plan: { sowDirect: { from: '2027-06-02', to: '2027-06-16' } },
      hostId: 'sweetcorn',
    });
    const plot = records({ plantings: [corn, beans] });
    const at = outlook({ today: '2027-06-03', library });
    const { company } = placePlantings(plot, at)[1]?.ctx ?? {};
    const from = company?.from ?? '';
    expect(from > '2027-06-03').toBe(true);
    const visits = visitsAhead(
      input(yearOfTasks(plot, at), { today: '2027-06-03', names: namesOf(plot) }),
      { ...saturday, jobs: 'growing' },
    );
    const sowing = visits.find(({ jobs }) =>
      jobs.some(
        ({ tasks: [{ kind, plantingId }] }) =>
          kind === 'sow-direct' && plantingId === 'runner-bean',
      ),
    );
    expect(sowing && visitLines(sowing, namesOf(plot)).find((line) => /^Sow/.test(line))).toBe(
      'Sow runner beans. Bed 1, by Wed 16 Jun. Wait for the main crop to be 30 cm tall, about mid Jun.',
    );
    expect(daysBetween(from, sowing?.date ?? '')).toBeLessThan(7);
    expect((sowing?.date ?? '') >= from).toBe(true);
  });

  it('has this winter’s yearly jobs again next winter', () => {
    const plot = records({ beds: [], trees: [aTree('t')] });
    const tasks = yearOfTasks(plot, outlook({ today }));
    expect(new Set(tasks.map(({ key }) => key)).size).toBe(tasks.length);
    const visits = visitsAhead(input(tasks, { names: namesOf(plot) }), saturday);
    const pruning = visits.filter((visit) => /prune/.test(visitTitle(visit, namesOf(plot))));
    expect(pruning.map(({ date }) => date)).toEqual(['2027-01-02', '2027-11-20']);
  });

  it('can be about sowing and planting only', () => {
    const tasks = [
      job('peas', '2027-01-01', '2027-02-01'),
      job('prune', '2027-01-01', '2027-02-01', { kind: 'tree-care' }),
    ];
    expect(daysFor(input(tasks), { ...saturday, jobs: 'growing' })).toEqual([
      ['2027-01-02', 'peas'],
    ]);
  });

  it('starts today only while the hour is still to come', () => {
    const friday = { ...saturday, weekday: 4 };
    const tasks = [job('peas', '2027-01-01', '2027-02-01')];
    expect(daysFor(input(tasks, { hour: 8 }), friday)[0]?.[0]).toBe('2027-01-01');
    expect(daysFor(input(tasks, { hour: 9 }), friday)[0]?.[0]).toBe('2027-01-08');
  });

  it('has every turn of a job that repeats, for a year and no longer', () => {
    const row: CustomTask = {
      ...meta,
      id: 'c',
      title: 'Strim',
      due: '2027-01-10',
      repeat: 'monthly',
    };
    const plot = records({ beds: [], customTasks: [row] });
    const given = input(plotTasks(plot, outlook({ today })), { customTasks: [row] });
    const days = daysFor(given);
    expect(days).toHaveLength(12);
    expect(days[0]).toEqual(['2027-01-09', 'custom:c:2027-01-10']);
    expect(days[1]).toEqual(['2027-02-06', 'custom:c:2027-02-10']);
    expect(days.every(([day = '']) => day < addDays(today, 366))).toBe(true);
  });

  it('has the sowing and the planting of a crop, each in its time', () => {
    const plot = records({ plantings: [aRow(aPlanting(leek, { bedId: '1' }))] });
    const visits = visitsAhead(
      input(plotTasks(plot, outlook({ today })), { names: namesOf(plot) }),
      { ...saturday, jobs: 'growing' },
    );
    const titles = visits.map((visit) => visitTitle(visit, namesOf(plot)));
    expect(titles[0]).toMatch(/^Allotment: sow leeks/);
    expect(titles.some((title) => title.includes('plant out the leeks'))).toBe(true);
  });
});

describe('calendarFile', () => {
  const lots = ['peas', 'beans; broad', 'chard', 'kale'].map((key) =>
    job(key, '2027-03-01', '2027-03-31', {
      title: `Sow ${key} – près du mûrier, ${'x'.repeat(30)}`,
    }),
  );
  const visits = visitsAhead(input(lots), saturday);
  const now = Date.parse('2027-01-01T12:00:00Z');
  const file = calendarFile(visits, { hour: 9, names, today, now });
  const unfolded = file.replace(/\r\n /g, '');

  it('has one event a visit, which rings when it starts', () => {
    expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(file.match(/BEGIN:VALARM/g)).toHaveLength(1);
    expect(unfolded).toContain('UID:visit-2027-03-01@allotment-planner\r\n');
    expect(unfolded).toContain('DTSTART:20270306T090000\r\n');
    expect(unfolded).toContain('DTSTAMP:20270101T120000Z\r\n');
    expect(unfolded).toContain('TRIGGER:PT0S\r\n');
    expect(unfolded).toContain(' and 2 more\r\n');
  });

  it('keeps to the format: short lines, and no bare commas or line ends in a text', () => {
    const lines = file.split('\r\n');
    expect(Math.max(...lines.map((line) => new TextEncoder().encode(line).length))).toBeLessThan(
      76,
    );
    expect(file.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
    const description = unfolded.split('\r\n').find((line) => line.startsWith('DESCRIPTION:•'));
    expect(description).toContain('beans\\; broad');
    expect(description).toContain('mûrier\\,');
    expect(description?.match(/• /g)).toHaveLength(4);
  });

  it('keeps the id of a week when another day is chosen, with a higher number', () => {
    const sunday = visitsAhead(input(lots), { ...saturday, weekday: 6 });
    const later = calendarFile(sunday, { hour: 9, names, today, now: now + 60_000 });
    const [before, after] = [file, later].map((text) => ({
      id: /UID:.*/.exec(text)?.[0],
      number: Number(/SEQUENCE:(\d+)/.exec(text)?.[1]),
    }));
    expect(after?.id).toBe(before?.id);
    expect(after?.number).toBeGreaterThan(before?.number ?? 0);
  });
});
