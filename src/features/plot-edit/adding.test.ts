import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, readLayout, repo } from '@/db';
import { pivot, translate } from '@/domain/geometry';
import type { Rect } from '@/domain/types';
import { type MapLayout, type MapTarget, useMapStore } from '@/map';
import { aBed, aPlot } from '@/test/db';
import { add, changeSort, changeTree, duplicate, repeat } from './adding';
import { adjust, flush, scope, undo, useEdits, useSaid } from './edits';
import { type Kind, kindsFor } from './model/kinds';
import { type Thing, thingOf } from './thing';

vi.mock('@/ui/Toast', () => ({ showToast: () => {} }));

const rect = (x: number, y: number, w: number, h: number): Rect => ({ type: 'rect', x, y, w, h });
const targets = {} as Record<'bed' | 'hedge' | 'tree', MapTarget>;

const layoutNow = async (): Promise<MapLayout> => {
  const layout = await readLayout();
  if (!layout) throw new Error('No plot');
  return layout;
};
const thing = async (target: MapTarget): Promise<Thing> => {
  const found = thingOf(await layoutNow(), target);
  if (!found) throw new Error('Gone');
  return found;
};
/** What was chosen by the change itself. */
const chosen = async (): Promise<Thing> => {
  const { selection } = useMapStore.getState();
  if (!selection) throw new Error('Nothing is selected');
  return thing(selection);
};
const kind = async (label: string): Promise<Kind> => {
  const found = kindsFor(await layoutNow())
    .flatMap((group) => group.kinds)
    .find((k) => k.label === label);
  if (!found) throw new Error(`No ${label}`);
  return found;
};
const steps = async () => (await db.editHistory.where({ scope }).toArray()).map((s) => s.label);

beforeEach(async () => {
  await db.open();
  await repo.transaction('Set up', async (tx) => {
    const { id: plotId } = await tx.add('plots', aPlot({ widthCm: 1500, heightCm: 800 }));
    const bed = await tx.add('beds', aBed(plotId, { shape: rect(550, 340, 300, 120), z: 4 }));
    const hedge = await tx.add('areas', {
      plotId,
      name: 'East hedge',
      kind: 'hedge',
      shape: rect(1400, 0, 100, 800),
      z: 2,
      heightCm: 210,
      evergreen: true,
      needsConfirm: true,
    });
    const tree = await tx.add('trees', {
      plotId,
      name: 'Plum tree',
      cropId: 'plum',
      x: 200,
      y: 200,
      canopyRadiusCm: 150,
      heightCm: 300,
      evergreen: false,
      locked: true,
      needsConfirm: true,
    });
    targets.bed = { kind: 'bed', id: bed.id };
    targets.hedge = { kind: 'area', id: hedge.id };
    targets.tree = { kind: 'tree', id: tree.id };
  });
  // The map has the middle of the plot in view.
  useMapStore.setState({ centre: () => ({ x: 700, y: 400 }), turn: 0, selection: null });
});

afterEach(async () => {
  await flush();
  useMapStore.getState().clearDrafts();
  useEdits.setState({ drag: null, isPending: false });
  await db.delete();
});

describe('something added', () => {
  it('stands where the user is looking, clear of the rest, chosen and named', async () => {
    await add(await kind('Bed'));
    const { record, name, shape } = await chosen();
    expect(name).toBe('Bed 2');
    expect(record).toMatchObject({ z: 5, use: 'annual', soil: 'loam' });
    expect(shape).toEqual(rect(550, 180, 300, 120)); // a path above Bed 1
    expect(useSaid.getState().text).toBe('Added: Bed 2');
  });

  it('is one step to undo', async () => {
    await add(await kind('Shed'));
    expect(await steps()).toEqual(['Add Shed']);
    expect((await layoutNow()).structures).toHaveLength(1);
    await undo();
    expect((await layoutNow()).structures).toEqual([]);
  });

  it('may lie under or over the rest when it is a path or a tree', async () => {
    await add(await kind('Path'));
    expect(pivot((await chosen()).shape)).toEqual({ x: 700, y: 400 });
    await add(await kind('Tree'));
    const tree = await chosen();
    expect(tree.record).toMatchObject({ x: 700, y: 400, canopyRadiusCm: 150, heightCm: 300 });
    // Solid things look for a place of their own.
    await add(await kind('Compost bay'));
    const { x, y } = pivot((await chosen()).shape);
    expect([x, y]).not.toEqual([700, 400]);
  });

  it('is on the plot, also when the map shows what is beside it', async () => {
    useMapStore.setState({ centre: () => ({ x: -500, y: 5000 }) });
    await add(await kind('Bed'));
    expect((await chosen()).shape).toEqual(rect(0, 680, 300, 120));
  });

  it('counts what the buttons did just before', async () => {
    adjust(await thing(targets.bed), 'move', (now) => translate(now, 0, 200));
    await add(await kind('Bed'));
    expect((await chosen()).shape).toEqual(rect(550, 340, 300, 120));
    expect(await steps()).toEqual(['Move Bed 1', 'Add Bed 2']);
  });
});

describe('a copy', () => {
  it('is made like the first, but nothing grows or lies on it, and nothing is said of it', async () => {
    const { plot } = await layoutNow();
    const { id } = targets.bed;
    const made = { raised: true, edging: 'timber', soilDepthCm: 30 } as const;
    const said = { needsConfirm: true, locked: true, notes: 'Bindweed', rotationSlot: 2 } as const;
    await repo.update('beds', id, { ...made, ...said, cover: 'mesh', mulch: 'compost' });
    await repo.add('plantings', {
      plotId: plot.id,
      bedId: id,
      cropId: 'leek',
      methodId: 'plants',
      layout: 'rows',
      seasonYear: 2027,
      plan: {},
      actual: {},
      seed: 1,
    });
    await duplicate(await thing(targets.bed));
    const { record, name, shape } = await chosen();
    expect(record.id).not.toBe(id);
    expect(record).toMatchObject({ ...made, cover: 'open', mulch: 'none', z: 5 });
    for (const key of Object.keys(said)) expect(record).not.toHaveProperty(key);
    expect(name).toBe('Bed 2');
    expect(shape).toEqual(rect(890, 340, 300, 120));
    expect(await db.plantings.where({ bedId: record.id }).count()).toBe(0);
    expect(await steps()).toEqual(['Duplicate Bed 1']);
  });

  it('of a tree is a tree of the same sort and size', async () => {
    await duplicate(await thing(targets.tree));
    const { record, name } = await chosen();
    expect(name).toBe('Plum tree 2');
    expect(record).toMatchObject({ cropId: 'plum', canopyRadiusCm: 150, heightCm: 300 });
    expect(record).not.toHaveProperty('locked');
  });

  it('of a water butt has yet to be measured and looked into', async () => {
    const { plot } = await layoutNow();
    const { result } = await repo.add('structures', {
      plotId: plot.id,
      name: 'Water butt',
      kind: 'waterbutt',
      shape: { type: 'circle', cx: 100, cy: 700, r: 30 },
      z: 1,
      heightCm: 95,
      butt: { capacityL: 210, levelL: 150, levelAt: '2027-05-01' },
    });
    await duplicate(await thing({ kind: 'structure', id: result.id }));
    const { record, name } = await chosen();
    expect(name).toBe('Water butt 2');
    expect(record).toMatchObject({ kind: 'waterbutt', heightCm: 95 });
    expect(record).not.toHaveProperty('butt');
  });

  it('comes in rows, numbered in their order, as one step', async () => {
    const places = [rect(890, 340, 300, 120), rect(550, 500, 300, 120), rect(890, 500, 300, 120)];
    await repeat(await thing(targets.bed), places);
    const { beds } = await layoutNow();
    const made = beds.filter((bed) => bed.id !== targets.bed.id);
    const byName = Object.fromEntries(made.map(({ name, shape }) => [name, shape]));
    expect(byName).toEqual({ 'Bed 2': places[0], 'Bed 3': places[1], 'Bed 4': places[2] });
    expect(new Set(beds.map((bed) => bed.z)).size).toBe(4);
    expect(useSaid.getState().text).toBe('Added: Bed 2 to Bed 4');
    await undo();
    expect((await layoutNow()).beds).toHaveLength(1);
  });

  it('of nothing is no step', async () => {
    await repeat(await thing(targets.bed), []);
    expect(await steps()).toEqual([]);
  });
});

describe('something that is something else', () => {
  it('keeps its place and its name says what it is', async () => {
    await changeSort(await thing(targets.hedge), 'area:fence');
    const { record, name, shape } = await thing(targets.hedge);
    expect(name).toBe('East fence');
    expect(shape).toEqual(rect(1400, 0, 100, 800));
    expect(record).toMatchObject({ kind: 'fence' });
    // A fence has a height of its own, and loses no leaves.
    for (const key of ['heightCm', 'evergreen', 'needsConfirm']) {
      expect(record).not.toHaveProperty(key);
    }
    expect(await steps()).toEqual(['Change East hedge to fence']);
  });

  it('is chosen still when it is kept in another table, and comes back in one step', async () => {
    await changeSort(await thing(targets.hedge), 'structure:stump');
    expect((await layoutNow()).areas).toEqual([]);
    const { target, record, name, shape } = await chosen();
    expect(target.kind).toBe('structure');
    expect(record).toMatchObject({ kind: 'stump' });
    expect(name).toBe('East tree stump');
    expect(shape).toEqual({ type: 'circle', cx: 1450, cy: 400, r: 30 });
    await undo();
    const back = await layoutNow();
    expect(back.structures).toEqual([]);
    expect(back.areas).toMatchObject([{ id: targets.hedge.id, kind: 'hedge', heightCm: 210 }]);
  });

  it('gets the next number when something is called that already', async () => {
    await add(await kind('Fence'));
    await repo.update('areas', targets.hedge.id, { name: 'Hedge' });
    await changeSort(await thing(targets.hedge), 'area:fence');
    expect((await thing(targets.hedge)).name).toBe('Fence 2');
  });

  it('keeps no name of its own when it had none', async () => {
    await repo.update('areas', targets.hedge.id, { name: undefined });
    await changeSort(await thing(targets.hedge), 'area:pond');
    const pond = await thing(targets.hedge);
    expect(pond.record).not.toHaveProperty('name');
    expect(pond.name).toBe('Pond');
    await changeSort(pond, 'structure:bench');
    expect((await chosen()).record.name).toBe('Bench');
  });

  it('stays as it is when it is that already', async () => {
    await changeSort(await thing(targets.hedge), 'area:hedge');
    expect(await steps()).toEqual([]);
    expect((await thing(targets.hedge)).record).toMatchObject({ heightCm: 210 });
  });

  it('is another tree, in its name too', async () => {
    const words = { before: 'Plum tree', now: 'Pear tree' };
    await changeTree(await thing(targets.tree), 'pear', words);
    const { record, name } = await thing(targets.tree);
    expect(name).toBe('Pear tree');
    expect(record).toMatchObject({ cropId: 'pear', canopyRadiusCm: 150 });
    expect(record).not.toHaveProperty('needsConfirm');
    expect(await steps()).toEqual(['Change Plum tree to pear tree']);
    await changeTree(await thing(targets.tree), undefined, { before: 'Pear tree', now: 'Tree' });
    expect((await thing(targets.tree)).record).not.toHaveProperty('cropId');
    expect((await thing(targets.tree)).name).toBe('Tree');
  });
});
