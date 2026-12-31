import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { compostWords, conditionTasks, litresInBags } from '../condition';
import { nextPlan, referenceFrost } from '../schedule';
import { aBed, aRow } from '../tasks/test-plot';
import type { Bed, Planting, TaskState } from '../types';
import {
  type BuyLine,
  canesWords,
  isBought,
  neededWords,
  type ShoppingRecords,
  shoppingList,
  shoppingText,
} from '.';

const today = '2026-12-31';
const frost = referenceFrost(2027);
const outlook = { library: builtInCatalogue, today, frost };
const at = (day: string) => Date.parse(`${day}T12:00:00Z`);

/** Dug, so that it asks for no compost of its own. */
const bed = (id: string, over: Partial<Bed> = {}) => aBed(id, { noDig: false, ...over });

const inBed = (id: string, cropId: string, bedId: string | null, over: Partial<Planting> = {}) => {
  const crop = builtInCatalogue.crop(cropId);
  const [method] = crop?.methods.slice(-1) ?? [];
  if (!crop || !method) throw new Error(cropId);
  return aRow({
    id,
    plotId: 'plot',
    bedId,
    cropId,
    methodId: method.id,
    layout: 'rows',
    seasonYear: 2027,
    plan: nextPlan({ crop, method }, frost, today),
    actual: {},
    seed: 1,
    ...over,
  });
};

const given = (over: Partial<ShoppingRecords> = {}): ShoppingRecords => ({
  plot: { createdAt: at('2026-01-01') },
  beds: [bed('1'), bed('2')],
  plantings: [],
  harvests: [],
  amendments: [],
  packets: [],
  growItems: [],
  taskStates: [],
  ...over,
});
const listOf = (over: Partial<ShoppingRecords> = {}) => shoppingList(given(over), outlook);
const state = (taskKey: string, over: Partial<TaskState> = {}): TaskState => ({
  ...{ id: taskKey, createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 },
  ...{ taskKey, state: 'done' },
  ...over,
});

describe('compost', () => {
  const beds = [aBed('1'), aBed('2')];

  it('adds up the winter mulch of the no-dig beds, in litres and in bags', () => {
    expect(listOf({ beds })).toEqual([
      {
        keys: ['buy:condition:top-up:1:2026', 'buy:condition:top-up:2:2026'],
        kind: 'compost',
        title: 'Compost for Beds 1 and 2',
        detail: 'About 180 litres, or 4 bags of 50.',
        window: { from: '2026-11-01', to: '2027-03-31' },
      },
    ]);
  });

  it('says the same on the job itself, for the beds that are chosen', () => {
    const on = { beds, plantings: [], amendments: [], crops: builtInCatalogue.crop };
    const jobs = conditionTasks(on, today).filter(({ key }) => key.includes('top-up'));
    expect(compostWords(jobs, on, today)).toBe(
      'That is about 180 litres, or 4 bags of 50, for all of them.',
    );
    expect(compostWords(jobs.slice(1), on, today)).toBe(
      'That is about 90 litres, or 2 bags of 50.',
    );
    expect(compostWords([], on, today)).toBe('');
  });

  it('counts a part of a bag as a bag', () => {
    expect(litresInBags(810)).toBe('about 810 litres, or 17 bags of 50');
    expect(litresInBags(40)).toBe('about 40 litres, or 1 bag of 50');
  });

  it('asks for none once the job is ticked off or turned down', () => {
    const taskStates = [
      state('condition:top-up:1:2026'),
      state('condition:top-up:2:2026', { state: 'dismissed' }),
    ];
    expect(listOf({ beds, taskStates })).toEqual([]);
  });
});

describe('compost that was bought in part', () => {
  it('leaves what is bought out of what is still to buy', () => {
    const beds = [aBed('1'), aBed('2', { soil: 'sandy-loam' })];
    const taskStates = [state('buy:condition:top-up:1:2026')];
    const lines = shoppingList(given({ beds, taskStates }), { ...outlook, today: '2027-02-02' });
    expect(lines.map((line) => [line.title, isBought(line, taskStates)])).toEqual([
      ['Compost for Bed 1', true],
      ['Compost for Bed 2', false],
    ]);
    expect(lines[1]?.detail).toBe('About 90 litres, or 2 bags of 50.');

    // Ticking the other one as well does not make one line of the two while the page is open.
    const both = [...taskStates, state('buy:condition:top-up:2:2026')];
    const after = shoppingList(
      given({ beds, taskStates: both }),
      { ...outlook, today: '2027-02-02' },
      taskStates,
    );
    expect(after.map(({ keys }) => keys)).toEqual(lines.map(({ keys }) => keys));
  });
});

describe('covers', () => {
  const meshFor = (plantings: Planting[], over: Partial<ShoppingRecords> = {}) =>
    listOf({ plantings, ...over }).filter(({ kind }) => kind === 'cover');

  it('has one piece of mesh for a bed, whatever grows under it, before anything is planted', () => {
    const lines = meshFor([inBed('a', 'kale', '1'), inBed('b', 'calabrese', '1')]);
    const mesh = lines.filter(({ title }) => title === 'Insect mesh for Bed 1');
    expect(mesh).toHaveLength(1);
    expect(mesh[0]?.detail).toMatch(/^About [\d.]+ by [\d.]+ m, for the kale and calabrese\. /);
    expect(mesh[0]?.window?.from.slice(0, 4)).toBe('2027');
    // Mesh keeps pigeons off as well.
    expect(lines.map(({ title }) => title)).not.toContain('Netting for Bed 1');
  });

  it('has netting as well where the birds come long before the mesh goes on', () => {
    const lines = meshFor([inBed('a', 'pea', '1')]);
    const from = (title: string) => lines.find((line) => line.title === title)?.window?.from;
    expect(from('Netting for Bed 1')).toBeDefined();
    const mesh = from('Insect mesh for Bed 1');
    if (mesh) expect(from('Netting for Bed 1')?.localeCompare(mesh)).toBe(-1);
  });

  it('goes once the warning of the pest has been answered', () => {
    const taskStates = [state('alert:cover:cabbage-caterpillars:2027:a')];
    const titles = (states: TaskState[]) =>
      meshFor([inBed('a', 'kale', '1')], { taskStates: states }).map(({ title }) => title);
    expect(titles([])).toContain('Insect mesh for Bed 1');
    expect(titles(taskStates)).not.toContain('Insect mesh for Bed 1');
  });

  it('reaches down to the soil on every side', () => {
    const [whole] = meshFor([inBed('a', 'carrot', '1')]);
    const [half] = meshFor([
      inBed('a', 'carrot', '1', { region: { type: 'rect', x: 0, y: 0, w: 150, h: 120 } }),
    ]);
    const length = (line?: BuyLine) => Number(/^About ([\d.]+)/.exec(line?.detail ?? '')?.[1]);
    expect(length(whole)).toBeGreaterThan(3);
    expect(length(half)).toBeLessThan(length(whole));
  });

  it('asks for none where the bed is covered, or nothing is to go into a bed', () => {
    const beds = [bed('1', { cover: 'mesh' })];
    expect(meshFor([inBed('a', 'carrot', '1')], { beds })).toEqual([]);
    expect(meshFor([inBed('a', 'carrot', null)])).toEqual([]);
    expect(meshFor([inBed('a', 'carrot', '1', { failed: true })])).toEqual([]);
  });
});

describe('canes', () => {
  it('names what each crop takes, and adds up the canes', () => {
    const lines = listOf({
      plantings: [
        inBed('a', 'runner-bean', '1', { plantCount: 16 }),
        inBed('b', 'climbing-french-bean', '2', { plantCount: 16 }),
      ],
    }).filter(({ kind }) => kind === 'support');
    expect(lines.map(({ title }) => title).sort()).toEqual([
      'For the climbing French beans in Bed 2',
      'For the runner beans in Bed 1',
    ]);
    for (const { detail, canes } of lines) {
      expect(detail).toMatch(/^\d+ canes of /);
      expect(canes?.count).toBeGreaterThan(0);
    }
    const total = lines.reduce((sum, { canes }) => sum + (canes?.count ?? 0), 0);
    const said = [...canesWords(lines).matchAll(/(\d+)(?: canes)? of/g)].map(([, n]) => Number(n));
    expect(said.reduce((sum, n) => sum + n, 0)).toBe(total);
    expect(canesWords(lines.slice(1))).toBe('');
  });
});

describe('boards', () => {
  const raised = { raised: true, createdAt: at('2026-12-01'), soilDepthCm: 20 };
  const boards = (over: Partial<ShoppingRecords>) =>
    listOf(over).filter(({ kind }) => kind === 'boards');

  it('goes all the way round a raised bed that is new', () => {
    expect(boards({ beds: [bed('1', raised)] })).toMatchObject([
      { title: 'Boards for Bed 1', detail: expect.stringMatching(/^About 8\.4 m .*20 cm high/) },
    ]);
  });

  it('is needed by the first crop that is planned there', () => {
    const plantings = [inBed('a', 'carrot', '1')];
    const [line] = boards({ beds: [bed('1', raised)], plantings });
    expect(line?.window?.from).toBe(plantings[0]?.plan.sowDirect?.from);
    expect(line?.window).toBeTruthy();
  });

  it('leaves out beds that were there from the start, are in use, or have no boards', () => {
    expect(boards({ beds: [bed('1', { ...raised, createdAt: at('2026-01-01') })] })).toEqual([]);
    expect(boards({ beds: [bed('1', { ...raised, edging: 'brick' })] })).toEqual([]);
    expect(boards({ beds: [bed('1', { ...raised, raised: false })] })).toEqual([]);
    const grown = inBed('a', 'carrot', '1', { actual: { sowDirect: '2026-12-10' } });
    expect(boards({ beds: [bed('1', raised)], plantings: [grown] })).toEqual([]);
  });
});

describe('in words', () => {
  const needed = (from: string, to = from) => neededWords({ window: { from, to } }, today);

  it('names the week, by its Monday', () => {
    expect(needed('2027-04-15')).toBe('Needed in the week of 12 Apr.');
    expect(needed('2027-04-12')).toBe('Needed in the week of 12 Apr.');
    expect(needed('2027-11-30')).toBe('Needed in the week of 29 Nov 2027.');
    expect(needed('2026-11-01', '2027-03-31')).toBe('Needed from now, by late Mar at the latest.');
    expect(needed('2026-12-20')).toBe('Needed now.');
  });

  it('is a line of text for each thing', () => {
    expect(shoppingText(listOf({ beds: [aBed('1')] }), today)).toBe(
      'Compost for Bed 1: about 90 litres, or 2 bags of 50. Needed from now, by late Mar at the latest.',
    );
  });

  it('is bought once every bed in the line is', () => {
    const [line] = listOf({ beds: [aBed('1'), aBed('2')] });
    if (!line) throw new Error('No line');
    const [first, second = ''] = line.keys;
    expect(isBought(line, [state(first)])).toBe(false);
    expect(isBought(line, [state(first), state(second)])).toBe(true);
  });
});

describe('young plants', () => {
  it('lists what the plan buys as plants, and not what it sows', () => {
    const lines = listOf({
      plantings: [
        inBed('a', 'strawberry', '1', { plantCount: 12 }),
        inBed('b', 'carrot', '2', { plantCount: 50 }),
      ],
    }).filter(({ kind }) => kind === 'plants');
    expect(lines).toMatchObject([{ title: 'Strawberry plants', detail: 'About 12, for Bed 1.' }]);
  });
});
