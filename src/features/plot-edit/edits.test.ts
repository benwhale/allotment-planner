import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, readLayout, repo } from '@/db';
import { translate } from '@/domain/geometry';
import type { Rect } from '@/domain/types';
import { type MapLayout, type MapTarget, useMapStore } from '@/map';
import { aBed, aPlot } from '@/test/db';
import { adjust, flush, remove, save, scope, setLocked, undo, useEdits } from './edits';
import { resized, turnedTo } from './model/shape';
import { type Thing, thingOf } from './thing';

const toasts = vi.hoisted(() => [] as { title: string; action?: { run: () => void } }[]);
vi.mock('@/ui/Toast', () => ({
  showToast: (toast: { title: string }) => void toasts.push(toast),
}));

const shape: Rect = { type: 'rect', x: 100, y: 100, w: 300, h: 120 };
let bed: MapTarget;
let tree: MapTarget;

/** As the map does it: the draft of a change that is stored by now goes. */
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
const steps = async () => (await db.editHistory.where({ scope }).toArray()).map((s) => s.label);
const drafts = () => useMapStore.getState().drafts;

beforeEach(async () => {
  await db.open();
  await repo.transaction('Set up', async (tx) => {
    const plot = await tx.add('plots', aPlot());
    const row = await tx.add('beds', aBed(plot.id, { shape, needsConfirm: true }));
    bed = { kind: 'bed', id: row.id };
    const { id } = await tx.add('trees', {
      plotId: plot.id,
      name: 'Plum tree',
      x: 700,
      y: 200,
      canopyRadiusCm: 150,
      heightCm: 300,
      evergreen: false,
    });
    tree = { kind: 'tree', id };
  });
});

afterEach(async () => {
  await flush();
  useMapStore.getState().clearDrafts();
  useEdits.setState({ drag: null, isPending: false });
  toasts.length = 0;
  await db.delete();
});

describe('what a drag leaves', () => {
  it('is saved as one step, and counts as having been looked at', async () => {
    const before = await thing(bed);
    const next = translate(shape, 50, 0);
    useMapStore.getState().setDraft(bed.id, next);
    await save(before, 'move', next);
    const after = await thing(bed);
    expect(after.shape).toEqual(next);
    expect(after.record.needsConfirm).toBeUndefined();
    expect(await steps()).toEqual(['Move Bed 1']);
    // The map lets go of the draft when it has the stored shape to draw.
    expect(drafts()[bed.id]).toBe(next);
    expect(useMapStore.getState()).toMatchObject({ settling: [bed.id] });
  });

  it('is a place and a canopy for a tree', async () => {
    await save(await thing(tree), 'resize', { type: 'circle', cx: 650, cy: 210, r: 180 });
    expect((await thing(tree)).record).toMatchObject({ x: 650, y: 210, canopyRadiusCm: 180 });
  });

  it('goes back to where it was when it cannot be saved, and says so', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const gone = await thing(bed);
    await repo.remove('beds', bed.id);
    const next = translate(shape, 50, 0);
    useMapStore.getState().setDraft(bed.id, next);
    await save(gone, 'move', next);
    expect(drafts()).toEqual({});
    expect(toasts.at(-1)?.title).toBe('Bed 1 could not be changed');
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it('keeps a newer draft while an earlier one is being saved', async () => {
    const before = await thing(bed);
    const [first, second] = [translate(shape, 50, 0), translate(shape, 90, 0)];
    useMapStore.getState().setDraft(bed.id, first);
    const saved = save(before, 'move', first);
    useMapStore.getState().setDraft(bed.id, second);
    await saved;
    expect(drafts()[bed.id]).toBe(second);
    expect(useMapStore.getState()).toMatchObject({ settling: [] });
  });
});

describe('what buttons do', () => {
  it('is drawn at once, and saved as one step when the presses stop', async () => {
    const it = await thing(bed);
    for (let i = 0; i < 4; i++) adjust(it, 'move', (now) => translate(now, 10, 0));
    expect(drafts()[bed.id]).toEqual({ ...shape, x: 140 });
    expect(useEdits.getState().isPending).toBe(true);
    expect(await steps()).toEqual([]);
    await vi.waitFor(async () => expect(await steps()).toEqual(['Move Bed 1']), 2000);
    expect((await thing(bed)).shape).toEqual({ ...shape, x: 140 });
    expect(useEdits.getState().isPending).toBe(false);
  });

  it('waits for the rest of a number that is being typed', async () => {
    const it = await thing(bed);
    adjust(it, 'move', (now) => ({ ...now, x: 1 }) as Rect, { isTyping: true });
    await new Promise((done) => setTimeout(done, 700));
    expect(await steps()).toEqual([]);
    adjust(it, 'move', (now) => ({ ...now, x: 120 }) as Rect);
    await flush();
    expect((await thing(bed)).shape).toEqual({ ...shape, x: 120 });
    expect(await steps()).toEqual(['Move Bed 1']);
  });

  it('is a step for each sort of change, and for each thing', async () => {
    const it = await thing(bed);
    adjust(it, 'move', (now) => translate(now, 10, 0));
    adjust(it, 'turn', (now) => turnedTo(now, 90));
    adjust(await thing(tree), 'move', (now) => translate(now, 0, 10));
    await flush();
    expect(await steps()).toEqual(['Move Bed 1', 'Turn Bed 1', 'Move Plum tree']);
    // The turn began where the move had ended, before the map had heard of it.
    expect((await thing(bed)).shape).toEqual({ ...shape, x: 110, rotationDeg: 90 });
    expect((await thing(tree)).record).toMatchObject({ x: 700, y: 210 });
  });

  it('begins again with another thing, also when the change is of the same sort', async () => {
    adjust(await thing(bed), 'move', (now) => translate(now, 10, 0));
    adjust(await thing(tree), 'move', (now) => translate(now, 10, 0));
    await flush();
    expect(await steps()).toEqual(['Move Bed 1', 'Move Plum tree']);
    expect((await thing(tree)).record).toMatchObject({ x: 710, y: 200, canopyRadiusCm: 150 });
  });

  it('works out a size from before the first press, so that rounding does not add up', async () => {
    const turned = { ...shape, rotationDeg: 33 };
    const it = { ...(await thing(bed)), shape: turned };
    const sides = { x: 1, y: 1 } as const;
    for (let i = 1; i <= 20; i++) {
      adjust(it, 'resize', (_, base) => resized(base, { w: 300 + i * 7, h: 120 }, sides));
    }
    expect(drafts()[bed.id]).toEqual(resized(turned, { w: 440, h: 120 }, sides));
  });

  it('leaves no step when it ends where it began', async () => {
    const it = await thing(bed);
    adjust(it, 'move', (now) => translate(now, 10, 0));
    adjust(it, 'move', (now) => translate(now, -10, 0));
    await flush();
    expect(await steps()).toEqual([]);
    expect(useMapStore.getState()).toMatchObject({ settling: [bed.id] });
  });

  it('is undone also when it was not saved yet', async () => {
    adjust(await thing(bed), 'move', (now) => translate(now, 10, 0));
    await undo();
    expect((await thing(bed)).shape).toEqual(shape);
  });
});

describe('locking and deleting', () => {
  it('locks and unlocks', async () => {
    await setLocked(await thing(bed), true);
    expect((await thing(bed)).record.locked).toBe(true);
    await setLocked(await thing(bed), false);
    expect((await thing(bed)).record).not.toHaveProperty('locked');
    expect(toasts.map((t) => t.title)).toEqual(['Bed 1 locked', 'Bed 1 unlocked']);
  });

  it('says how many crops go with a bed, and brings all of it back', async () => {
    const { plot } = await layoutNow();
    for (const deleted of [false, false, true]) {
      const { result } = await repo.add('plantings', {
        plotId: plot.id,
        bedId: bed.id,
        cropId: 'leek',
        methodId: 'plants',
        layout: 'rows',
        seasonYear: 2027,
        plan: {},
        actual: {},
        seed: 1,
      });
      if (deleted) await repo.remove('plantings', result.id);
    }
    await remove(await thing(bed));
    expect(toasts.at(-1)?.title).toBe('Bed 1 and its 2 crops deleted');
    expect((await layoutNow()).beds).toEqual([]);
    toasts.at(-1)?.action?.run();
    await vi.waitFor(async () => expect((await layoutNow()).beds).toHaveLength(1));
    await remove(await thing(tree));
    expect(toasts.at(-1)?.title).toBe('Plum tree deleted');
  });
});
