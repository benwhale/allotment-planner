import { describe, expect, it } from 'vitest';
import { apple, leek, strawberry, tomato } from '../schedule/test-crops';
import type { Crop, Reason, Task, TaskState, WateringEvent } from '../types';
import { type Agenda, agenda } from './agenda';
import { plotTasks } from './gather';
import { nameList, type PlotNames, titleWith } from './names';
import { aHarvest, aTree, namesOf, outlook, records } from './test-plot';
import {
  byPlace,
  harvestWords,
  jobTitle,
  jobWords,
  leadSentence,
  placeWords,
  pouredWords,
  shortWords,
} from './words';

const today = '2027-05-12';
const crops: Record<string, Crop> = { leek, strawberry, tomato };
const beds: Record<string, string> = {
  b1: 'Bed 1',
  b2: 'Bed 2',
  long: 'Long border',
  s: 'Strawberry bed',
};

const names: PlotNames = {
  bed: (id) => beds[id] ?? `Bed ${id}`,
  tree: (id) => (id === 'apple' ? 'Apple tree' : 'Plum tree'),
  crop: ({ plantingId, treeId }) => (treeId ? apple : crops[plantingId ?? '']),
};

const task = (over: Partial<Task> = {}): Task => ({
  key: `${over.bedId}${over.treeId}`,
  kind: 'care',
  title: 'Water in dry spells',
  window: { from: '2027-05-01', to: '2027-05-31' },
  reasons: [],
  ...over,
});

/** The only row that these tasks make. */
function row(...tasks: Task[]) {
  const { overdue, today: due, week } = agenda(tasks, [], today, names);
  const [job, ...others] = [...overdue, ...due, ...week];
  if (!job || others.length > 0) throw new Error('Expected one row');
  return { title: jobTitle(job, names), ...jobWords(job, today, names) };
}

describe('nameList', () => {
  it('says a shared name once', () => {
    expect(nameList(['Bed 2', 'Bed 3', 'Bed 7'])).toBe('Beds 2, 3 and 7');
    expect(nameList(['Raised bed 1', 'Raised bed 2'])).toBe('Raised beds 1 and 2');
    expect(nameList(['Bed 1', 'Long border'])).toBe('Bed 1 and Long border');
    expect(nameList(['Bed 1', 'Row 2'])).toBe('Bed 1 and Row 2');
    expect(nameList(['Bed 1'])).toBe('Bed 1');
    expect(nameList([])).toBe('');
  });

  it('counts things that have the same name', () => {
    expect(nameList(['Plum tree', 'Apple tree', 'Plum tree'])).toBe('2 Plum trees and Apple tree');
  });
});

describe('byPlace', () => {
  const places = (...tasks: Task[]) =>
    byPlace(agenda(tasks, [], today, names).today, names).map(({ place, jobs }) => [
      place,
      ...jobs.map((job) => `${jobTitle(job, names)}: ${shortWords(job, today, names)}`),
    ]);

  it('puts the jobs of a bed together, where the most pressing of them is', () => {
    const inBed = (title: string, bedId: string, to: string) =>
      task({ key: title, title, bedId, plantingId: 'tomato', window: { from: today, to } });
    expect(
      places(
        inBed('Pinch out the side shoots', 'b2', '2027-05-14'),
        inBed('Stake them', 'b1', '2027-05-20'),
        inBed('Feed the outdoor tomatoes', 'b2', '2027-05-31'),
      ),
    ).toEqual([
      [
        'Bed 2',
        'Pinch out the side shoots: Outdoor tomatoes, by Fri 14 May.',
        'Feed the outdoor tomatoes: By Mon 31 May.',
      ],
      ['Bed 1', 'Stake them: Outdoor tomatoes, by Thu 20 May.'],
    ]);
  });

  it('has what is sown on a windowsill indoors, with the bed that it is for', () => {
    const sow = { kind: 'sow-indoors', title: 'Sow indoors', plantingId: 'tomato' } as const;
    expect(places(task({ ...sow, bedId: 'b2' }))).toEqual([
      ['Indoors', 'Sow indoors: Outdoor tomatoes for Bed 2, by Mon 31 May.'],
    ]);
  });

  it('names trees and several beds, and keeps what has no place to itself', () => {
    const own = { kind: 'custom', title: 'Mend the gate', key: 'own' } as const;
    expect(
      places(
        task({ plantingId: 'tomato', bedId: 'b1' }),
        task({ plantingId: 'tomato', bedId: 'b2' }),
        task({ kind: 'tree-care', title: 'Thin the fruit', treeId: 'apple' }),
        task(own),
      ).map(([place]) => place),
    ).toEqual(['Beds 1 and 2', 'Apple tree', 'Elsewhere']);
  });
});

describe('titleWith', () => {
  const titled = (title: string, bedId: string) =>
    titleWith('3 beds', task({ kind: 'condition', title, bedId }), names);

  it('puts other words in the place of the bed', () => {
    expect(titled('Cover Bed 1 for the winter', 'b1')).toBe('Cover 3 beds for the winter');
    expect(titled('Lime Long border', 'long')).toBe('Lime 3 beds');
  });

  it('leaves a title alone that does not have the bed in it', () => {
    expect(titled('Water in dry spells', 'b1')).toBe('Water in dry spells');
  });
});

describe('the line under a job', () => {
  it('says where, by when and why', () => {
    const job = row(
      task({
        kind: 'sow-direct',
        title: 'Sow leeks',
        plantingId: 'leek',
        bedId: 'b1',
        reasons: [{ kind: 'soil-temp', c: 11.8, needC: 7 }],
      }),
    );
    expect(job).toEqual({
      title: 'Sow leeks',
      where: 'Bed 1',
      when: 'by Mon 31 May',
      why: 'Soil is warm enough at 12 °C.',
    });
  });

  it('words every kind of deadline', () => {
    const when = (from: string, to: string, over: Partial<Task> = {}) =>
      row(task({ window: { from, to }, ...over })).when;
    expect(when('2027-05-01', '2027-05-12')).toBe('today');
    expect(when('2027-05-01', '2027-05-13')).toBe('by tomorrow');
    expect(when('2027-05-01', '2027-05-14')).toBe('by Fri 14 May');
    expect(when('2027-05-01', '2027-05-11')).toBe('due yesterday');
    expect(when('2027-04-01', '2027-04-30')).toBe('due 12 days ago');
    expect(when('2027-04-01', '2027-04-22')).toBe('due 3 weeks ago');
    expect(when('2027-05-13', '2027-05-20')).toBe('from tomorrow');
    expect(when('2027-05-15', '2027-05-20')).toBe('from Sat 15 May');
    expect(when('2027-05-15', '2027-06-20', { kind: 'harvest' })).toBe('from about Sat 15 May');
    expect(when('2027-05-01', '2027-05-20', { kind: 'wait' })).toBe('not yet');
  });

  it('goes by the day that the user gave a job of their own', () => {
    const when = (from: string, to: string, until?: string) => {
      const own = task({ key: 'own', kind: 'custom', window: { from, to } });
      const state = { taskKey: 'own', state: 'snoozed', until } as TaskState;
      const { today: now, week, later } = agenda([own], until ? [state] : [], today, names);
      const [job] = [...now, ...week, ...later];
      return job && jobWords(job, today, names).when;
    };
    expect(when('2027-05-12', '2028-05-11')).toBe('any time');
    expect(when('2027-05-13', '2027-05-13')).toBe('by tomorrow');
    expect(when('2027-05-15', '2027-05-15')).toBe('by Sat 15 May');
    expect(when('2027-05-12', '2028-05-11', '2027-05-15')).toBe('from Sat 15 May');
    expect(when('2027-05-13', '2027-05-13', '2027-05-15')).toBe('from Sat 15 May');
    // To the day however far off, and with its year when it could be taken for that of this one.
    expect(when('2027-08-20', '2027-08-20')).toBe('by Fri 20 Aug');
    expect(when('2028-04-20', '2028-04-20')).toBe('by Thu 20 Apr 2028');
  });

  it('names the crop when the title does not', () => {
    const where = (over: Partial<Task>) => row(task(over)).where;
    expect(where({ plantingId: 'tomato', bedId: 'b1' })).toBe('Outdoor tomatoes in Bed 1');
    expect(where({ plantingId: 'tomato' })).toBe('Outdoor tomatoes');
    expect(where({ plantingId: 'leek', bedId: 'b1', title: 'Net the leeks' })).toBe('Bed 1');
    expect(where({ plantingId: 'strawberry', bedId: 's' })).toBe('Strawberry bed');
    expect(where({ kind: 'tree-care', treeId: 'apple' })).toBe('Apple tree');
    const which = { ...names, whichTree: () => 'to the north' };
    const plum = task({ kind: 'tree-care', treeId: 'plum-1' });
    expect(placeWords(plum, which)).toBe('Plum tree to the north');
    expect(where({ kind: 'custom', bedId: 'b2' })).toBe('Bed 2');
    expect(where({ kind: 'custom' })).toBe('');
    const indoors = {
      kind: 'sow-indoors',
      title: 'Sow leeks indoors',
      plantingId: 'leek',
    } as const;
    expect(where({ ...indoors, bedId: 'b2' })).toBe('For Bed 2');
    expect(where({ ...indoors, title: 'Sow indoors', bedId: 'b2' })).toBe('Leeks for Bed 2');
  });

  it('gives one sentence of the reasons', () => {
    const why = (over: Partial<Task>) => row(task(over)).why;
    const note = 'About 7 cm of compost. Keep it off the buds.';
    expect(why({ reasons: [{ kind: 'text', text: note }] })).toBe('About 7 cm of compost.');
    expect(why({})).toBe('Best from 1 to 31 May.');
    expect(why({ kind: 'clear' })).toBe('Its season is over.');
    const ahead = { from: '2027-05-15', to: '2027-05-29' };
    expect(why({ kind: 'clear', window: ahead })).toBe('Its season ends then.');
    expect(why({ kind: 'custom' })).toBe('');
  });
});

describe('one row for several alike', () => {
  const cover = (bedId: string) =>
    task({ kind: 'condition', bedId, title: `Cover ${names.bed(bedId)} for the winter` });

  it('counts the beds and lists them', () => {
    expect(row(cover('b1'), cover('b2'))).toMatchObject({
      title: 'Cover 2 beds for the winter',
      where: 'Beds 1 and 2',
    });
    expect(row(cover('b1'))).toMatchObject({ title: 'Cover Bed 1 for the winter', where: '' });
  });

  it('does not list more than six', () => {
    const many = Array.from({ length: 7 }, (_, i) => cover(String(i + 3)));
    expect(row(...many)).toMatchObject({ title: 'Cover 7 beds for the winter', where: '' });
  });

  it('names the beds of a crop once, and every tree', () => {
    const tomatoes = (key: string, bedId: string) => task({ key, plantingId: 'tomato', bedId });
    expect(row(tomatoes('a', 'b1'), tomatoes('b', 'b2'), tomatoes('c', 'b2')).where).toBe(
      'Outdoor tomatoes in Beds 1 and 2',
    );
    const tree = (treeId: string) => task({ kind: 'tree-care', title: 'Thin the fruit', treeId });
    expect(row(tree('apple'), tree('plum-1'), tree('plum-2')).where).toBe(
      'Apple tree and 2 Plum trees',
    );
  });

  it('tells them apart by their place', () => {
    expect(placeWords(cover('b1'), names)).toBe('Bed 1');
    expect(placeWords(task({ treeId: 'apple' }), names)).toBe('Apple tree');
    expect(placeWords(task({ title: 'Strim the path' }), names)).toBe('Strim the path');
  });
});

describe('the line under a crop that is ready', () => {
  const words = (from: string, to: string, key = 'leek:firstHarvest', reasons: Reason[] = []) =>
    harvestWords(
      task({
        key,
        reasons,
        kind: 'harvest',
        title: 'Lift leeks',
        plantingId: 'leek',
        bedId: 'b1',
        window: { from, to },
      }),
      today,
      names,
    );

  it('says since when it is ready, or when it was last picked', () => {
    expect(words('2027-05-04', '2027-07-20')).toEqual({
      where: 'Bed 1',
      when: 'ready since about Tue 4 May',
      why: '',
    });
    expect(words('2027-04-20', '2027-07-20').when).toBe('ready since mid Apr');
    expect(words('2027-05-11', '2027-07-20').when).toBe('ready about now');
    expect(words('2027-05-11', '2027-07-20', 'leek:pick:2027-05-09').when).toBe(
      'last picked 3 days ago',
    );
  });

  it('forgets last year’s pickings when a new season starts', () => {
    const tree = aTree('apple', { plantedYear: 2020 });
    const on = '2027-09-20';
    const picked = (...dates: string[]) => {
      const harvests = dates.map((date) => aHarvest({ treeId: 'apple', date }));
      const plot = records({ trees: [tree], harvests });
      const jobs = plotTasks(plot, outlook({ today: on })).filter((t) => t.kind === 'harvest');
      return jobs.map((job) => harvestWords(job, on, namesOf(plot)).when);
    };
    expect(picked('2026-09-28')).toEqual(['ready since early Sep']);
    expect(picked('2026-09-28', '2027-09-16')).toEqual(['last picked 4 days ago']);
  });

  it('says when it is nearly over', () => {
    expect(words('2027-04-20', '2027-05-22').why).toBe('The season ends about Sat 22 May.');
  });

  it('says rather when the ground is needed for the next crop', () => {
    const why = (date: string) =>
      words('2027-04-20', '2027-05-22', undefined, [
        { kind: 'follow-on', cropId: 'broad-bean', date },
      ]).why;
    expect(why('2027-05-20')).toBe('The next crop needs the ground from Thu 20 May.');
    expect(why('2027-05-10')).toBe('The next crop is waiting for the ground.');
  });
});

it('says how much was poured, for a round of beds all together', () => {
  const defaults = {
    soil: 'loam',
    wateringMethod: 'can',
    canLitres: 10,
    hoseLitresPerMin: 12,
  } as const;
  const said = (kind: WateringEvent['kind'], ...litres: number[]) =>
    pouredWords(
      litres.map((n) => ({ kind, litres: n, method: 'can' })),
      defaults,
    );
  expect(said('soak', 41)).toBe('A good soak, about 40 litres');
  expect(said('cans', 20)).toBe('2 cans, 20 litres');
  expect(said('soak', 96, 96, 117)).toBe('About 310 litres in all');
  const three = [40, 40, 41].map((litres) => ({ kind: 'soak', litres, method: 'can' }) as const);
  expect(pouredWords(three, defaults, { name: 'Water butt' })).toBe(
    'About 120 litres in all from the water butt',
  );
});

describe('leadSentence', () => {
  const job = (id: string, to: string) => ({
    id,
    tasks: [task({ key: id })] as const,
    window: { from: '2027-05-01', to },
  });
  const lead = (over: Partial<Agenda>, thirsty = 0) =>
    leadSentence(
      {
        closing: [],
        overdue: [],
        today: [],
        week: [],
        later: [],
        harvest: [],
        next: null,
        ...over,
      },
      thirsty,
      today,
    );
  const urgent = job('a', '2027-05-14');
  const open = job('b', '2027-06-30');
  const late = job('c', '2027-05-02');
  const ready = task({ kind: 'harvest', title: 'Pick plums' });
  const alsoReady = task({ kind: 'harvest', title: 'Pick apples' });

  it('puts first what cannot wait for next week', () => {
    expect(
      lead({ overdue: [late], today: [urgent, open, open], harvest: [ready, alsoReady] }, 2),
    ).toBe('2 beds need water and 2 jobs are due. 2 more can wait and 2 crops are ready.');
    expect(lead({ today: [urgent] }, 1)).toBe('1 bed needs water and 1 job is due.');
    expect(lead({ today: [open], harvest: [ready] }, 1)).toBe(
      '1 bed needs water. 1 job can be done and 1 crop is ready.',
    );
  });

  it('takes a job to be due when it cannot wait for a visit in a week', () => {
    expect(lead({ today: [job('a', '2027-05-18')] })).toBe('1 job is due.');
    expect(lead({ today: [job('a', '2027-05-19')] })).toBe(
      'Nothing is pressing. 1 job can be done.',
    );
  });

  it('counts a crop once, however many trees or beds there are of it', () => {
    expect(lead({ harvest: [ready, ready, alsoReady] })).toBe(
      'Nothing is pressing. 2 crops are ready.',
    );
  });

  it('says so when nothing is pressing', () => {
    expect(lead({ today: [open, open, open], harvest: [ready] })).toBe(
      'Nothing is pressing. 3 jobs can be done and 1 crop is ready.',
    );
  });

  it('looks ahead on a day with nothing to do', () => {
    const sow = task({ title: 'Sow broad beans' });
    const pick = task({ kind: 'harvest', title: 'Pick chard' });
    const next = (task: Task, from: string) => lead({ next: { task, from } });
    expect(next(sow, '2027-05-13')).toBe(
      'Nothing is due today. Next: sow broad beans from tomorrow.',
    );
    expect(next(sow, '2027-05-21')).toBe(
      'Nothing is due today. Next: sow broad beans from Fri 21 May.',
    );
    expect(next(sow, '2027-10-27')).toBe(
      'Nothing is due today. Next: sow broad beans from late Oct.',
    );
    expect(next(pick, '2027-05-21')).toBe(
      'Nothing is due today. Next: pick chard from about Fri 21 May.',
    );
    const own = task({
      kind: 'custom',
      title: 'Mend the gate',
      window: { from: '2027-05-21', to: '2027-05-21' },
    });
    expect(next(own, '2027-05-21')).toBe(
      'Nothing is due today. Next: mend the gate by Fri 21 May.',
    );
    expect(next({ ...own, title: 'RHS show tickets' }, '2027-05-21')).toBe(
      'Nothing is due today. Next: RHS show tickets by Fri 21 May.',
    );
    expect(lead({})).toBe('Nothing is due today.');
  });
});
