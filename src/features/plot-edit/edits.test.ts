import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, readLayout, repo, useUndoState } from '@/db';
import { translate } from '@/domain/geometry';
import type { Rect } from '@/domain/types';
import { type MapLayout, type MapTarget, useMapStore } from '@/map';
import { aBed, aPlot } from '@/test/db';
import {
  adjust,
  adjustHeight,
  endTyping,
  flush,
  heightNow,
  isTypingNow,
  redo,
  remove,
  save,
  scope,
  setLocked,
  settle,
  undo,
  useEdits,
} from './edits';
import { asForm } from './model/form';
import { resized, turnedTo } from './model/shape';
import { type Thing, thingOf } from './thing';

const toasts = vi.hoisted(
  () => [] as { title: string; detail?: string; action?: { run: () => void } }[],
);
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
const aCrop = (plotId: string, region?: Rect) => ({
  plotId,
  bedId: bed.id,
  cropId: 'leek',
  methodId: 'plants' as const,
  layout: 'rows' as const,
  seasonYear: 2027,
  plan: {},
  actual: {},
  seed: 1,
  region,
});
const steps = async () => (await db.editHistory.where({ scope }).toArray()).map((s) => s.label);
const drafts = () => useMapStore.getState().drafts;
const settled = () => vi.waitFor(() => expect(useEdits.getState().isPending).toBe(false));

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
  useEdits.setState({ drag: null, isPending: false, height: null });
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

describe('the crops of a bed that gets smaller', () => {
  const part = (x: number, w: number): Rect => ({ type: 'rect', x, y: 0, w, h: 120 });
  const plant = async (...regions: (Rect | undefined)[]) => {
    const { plot } = await layoutNow();
    for (const region of regions) await repo.add('plantings', aCrop(plot.id, region));
  };
  const crops = async () =>
    (await db.plantings.toArray()).map((p) => (p.bedId ? (p.region as Rect | undefined)?.w : null));
  const resizeTo = async (w: number) => save(await thing(bed), 'resize', { ...shape, w });

  it('are not cut or put out without a word, or without a way back', async () => {
    await plant(part(0, 100), part(100, 100), part(200, 100));
    await resizeTo(250);
    expect(await crops()).toEqual([100, 100, 50]);
    expect(toasts.at(-1)?.title).toBe('1 crop has less room in Bed 1');
    await resizeTo(150);
    expect(await crops()).toEqual([100, 50, null]);
    expect(toasts.at(-1)).toMatchObject({
      title: '1 crop no longer fits in Bed 1',
      detail: '1 crop has less room there.',
    });
    toasts.at(-1)?.action?.run();
    await vi.waitFor(async () => expect(await crops()).toEqual([100, 100, 50]));
    expect((await thing(bed)).shape).toMatchObject({ w: 250 });
    await resizeTo(90);
    expect(toasts.at(-1)).toMatchObject({
      title: '2 crops no longer fit in Bed 1',
      detail: '1 crop has less room there.',
    });
  });

  it('are mentioned as well when Undo or Redo takes the ground away', async () => {
    await resizeTo(400);
    await plant(part(0, 100), part(300, 100));
    await undo();
    expect(await crops()).toEqual([100, null]);
    expect(toasts.at(-1)).toMatchObject({
      title: '1 crop no longer fits in Bed 1',
      detail: 'Redo puts this right.',
    });
    toasts.length = 0;
    await redo();
    expect(await crops()).toEqual([100, 100]);
    expect(toasts).toEqual([]);

    await resizeTo(350);
    await undo();
    toasts.length = 0;
    await redo();
    expect(toasts.at(-1)).toMatchObject({
      title: '1 crop has less room in Bed 1',
      action: { label: 'Undo' },
    });
  });

  it('are those of the step that was done again, and of no other', async () => {
    await plant(part(0, 100), part(200, 100));
    await resizeTo(250);
    const { label, action } = { label: toasts.at(-1)?.title, action: toasts.at(-1)?.action };
    expect(label).toBe('1 crop has less room in Bed 1');
    await save(await thing(tree), 'resize', { type: 'circle', cx: 700, cy: 200, r: 90 });
    // The older step is taken back from its message, and is the one that Redo does again.
    action?.run();
    await vi.waitFor(async () => expect(await crops()).toEqual([100, 100]));
    toasts.length = 0;
    await redo();
    expect(await crops()).toEqual([100, 50]);
    expect(toasts.at(-1)).toMatchObject({ title: label });
    // The later one has nothing to do with crops.
    toasts.length = 0;
    await undo();
    await redo();
    expect((await thing(tree)).record).toMatchObject({ canopyRadiusCm: 90 });
    expect(toasts).toEqual([]);
  });

  it('stay where they stand in one that becomes an L-shape, unless they stood in its missing corner', async () => {
    const [left, top, corner] = [
      part(0, 100),
      { ...part(200, 100), h: 60 },
      { ...part(200, 100), y: 60, h: 60 },
    ];
    await plant(left, top, corner);
    await save(await thing(bed), 'shape', asForm(shape, 'ell', 0));
    const regions = (await db.plantings.toArray()).map((p) => (p.bedId ? p.region : null));
    expect(regions).toEqual([left, top, null]);
    expect(toasts.at(-1)?.title).toBe('1 crop no longer fits in Bed 1');
    await undo();
    expect(await crops()).toEqual([100, 100, 100]);
  });

  it('are not mentioned when they keep their ground', async () => {
    await plant(undefined, part(0, 100)); // one that fills the bed, whatever its size
    await resizeTo(140);
    await resizeTo(300);
    await save(await thing(bed), 'move', translate(shape, 50, 0));
    await save(await thing(tree), 'resize', { type: 'circle', cx: 700, cy: 200, r: 90 });
    expect(await crops()).toEqual([undefined, 100]);
    expect(toasts).toEqual([]);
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
    await settled();
  });

  it('can be undone at any moment, also while it is being saved', async () => {
    const seen: boolean[] = [];
    const { result } = renderHook(() => {
      const { canUndo } = useUndoState(scope);
      const isPending = useEdits((s) => s.isPending);
      seen.push(canUndo || isPending);
      return { canUndo, isPending };
    });
    await waitFor(() => expect(result.current).toEqual({ canUndo: false, isPending: false }));
    const it = await thing(bed);
    seen.length = 0;
    adjust(it, 'move', (now) => translate(now, 10, 0));
    await waitFor(() => expect(result.current).toEqual({ canUndo: true, isPending: false }), {
      timeout: 2000,
    });
    // The button never went out under a finger on its way to it.
    expect(seen).not.toContain(false);
  });

  it('is not held up by a drag that ends while it is being saved', async () => {
    const it = await thing(bed);
    adjust(it, 'move', (now) => translate(now, 10, 0));
    void flush(); // as when the finger takes hold
    await save(await thing(tree), 'move', { type: 'circle', cx: 650, cy: 210, r: 150 });
    expect(await steps()).toEqual(['Move Bed 1', 'Move Plum tree']);
    // While it is pending, nothing can be done again.
    await settled();
  });

  it('waits for the rest of a number that is being typed', async () => {
    const it = await thing(bed);
    adjust(it, 'move', (now) => ({ ...now, x: 1 }) as Rect, { isTyping: true });
    expect(isTypingNow()).toBe(true);
    await new Promise((done) => setTimeout(done, 700));
    expect(await steps()).toEqual([]);
    adjust(it, 'move', (now) => ({ ...now, x: 120 }) as Rect);
    expect(isTypingNow()).toBe(false);
    await flush();
    expect((await thing(bed)).shape).toEqual({ ...shape, x: 120 });
    expect(await steps()).toEqual(['Move Bed 1']);
  });

  it('keeps what is only tried until something else is done', async () => {
    const it = await thing(bed);
    const round = { type: 'circle', cx: 160, cy: 250, r: 60 } as const;
    adjust(it, 'shape', () => round, { isTrying: true });
    endTyping(); // nothing to end
    expect(isTypingNow()).toBe(false); // so an app that is put away saves it
    await new Promise((done) => setTimeout(done, 700));
    expect(await steps()).toEqual([]);
    expect(drafts()[bed.id]).toEqual(round);
    adjust(it, 'move', (now) => translate(now, 10, 0));
    await vi.waitFor(async () => expect((await steps()).at(-1)).toBe('Move Bed 1'), 2000);
    expect(await steps()).toHaveLength(2);
    expect((await thing(bed)).shape).toEqual({ ...round, cx: 170 });
  });

  it('takes a field that is left for the end of the typing, whatever was in it', async () => {
    adjust(await thing(bed), 'move', (now) => translate(now, 10, 0), { isTyping: true });
    endTyping();
    expect(isTypingNow()).toBe(false);
    // Still to be saved, so that Undo can be pressed meanwhile.
    expect(useEdits.getState().isPending).toBe(true);
    await vi.waitFor(async () => expect(await steps()).toEqual(['Move Bed 1']), 2000);
    endTyping(); // nothing to end
    await settled();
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

  it('is let go of too when a drag has come in between, and nothing came of that', async () => {
    const it = await thing(bed);
    const { setDraft } = useMapStore.getState();
    adjust(it, 'move', (now) => translate(now, 10, 0));
    const earlier = drafts()[bed.id];
    if (!earlier) throw new Error('No draft');
    setDraft(bed.id, translate(shape, 90, 0));
    const saved = flush();
    // The finger lifts where it came down, before the change from before it is stored.
    setDraft(bed.id, earlier);
    await Promise.all([saved, settle(bed.id, earlier)]);
    expect(await steps()).toEqual(['Move Bed 1']);
    expect(useMapStore.getState()).toMatchObject({ settling: [bed.id] });
    // Or after it.
    setDraft(bed.id, translate(shape, 90, 0));
    setDraft(bed.id, earlier);
    expect(useMapStore.getState()).toMatchObject({ settling: [] });
    await settle(bed.id, earlier);
    expect(useMapStore.getState()).toMatchObject({ settling: [bed.id] });
  });

  it('is undone also when it was not saved yet', async () => {
    adjust(await thing(bed), 'move', (now) => translate(now, 10, 0));
    await undo();
    expect((await thing(bed)).shape).toEqual(shape);
  });
});

describe('a height, which the map does not draw', () => {
  /** What the field shows for the tree as the screen has it. */
  const shown = (it: Thing) => heightNow(it, useEdits.getState().height);
  const heightOf = async () => ((await thing(tree)).record as { heightCm: number }).heightCm;

  it('is shown at once, and still while the screen has the old one', async () => {
    const before = await thing(tree);
    expect(shown(before)).toBe(300);
    adjustHeight(before, 310);
    expect(shown(before)).toBe(310);
    await flush();
    expect(shown(before)).toBe(310);
    expect(shown(await thing(tree))).toBe(310);
    expect(await steps()).toEqual(['Change the height of Plum tree']);
  });

  it('gives way to one that comes from elsewhere, also when that was the old one', async () => {
    adjustHeight(await thing(tree), 450);
    await flush();
    await repo.update('trees', tree.id, { heightCm: 300 });
    expect(shown(await thing(tree))).toBe(300);
    await repo.update('trees', tree.id, { heightCm: 450 });
    await undo();
    expect(shown(await thing(tree))).toBe(await heightOf());
  });

  it('counts a press from what is shown, and not from what the screen has yet', async () => {
    const before = await thing(tree);
    adjustHeight(before, 310);
    await flush();
    // Down again, before the screen has heard of the first.
    adjustHeight(before, 300);
    expect(shown(before)).toBe(300);
    await flush();
    expect(await heightOf()).toBe(300);
    expect(await steps()).toHaveLength(2);
  });

  it('is let go when it ends where it began', async () => {
    const before = await thing(tree);
    adjustHeight(before, 310);
    adjustHeight(before, 300);
    await flush();
    expect(await steps()).toEqual([]);
    await repo.update('trees', tree.id, { heightCm: 520 });
    expect(shown(await thing(tree))).toBe(520);
  });

  it('keeps a newer one while an earlier one is being saved', async () => {
    const before = await thing(tree);
    adjustHeight(before, 310);
    const saved = flush();
    adjustHeight(before, 330);
    await saved;
    expect(shown(await thing(tree))).toBe(330);
    await flush();
    expect(await heightOf()).toBe(330);
  });

  it('goes back when it cannot be saved, and says so', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const before = await thing(tree);
    adjustHeight(before, 0); // no tree is
    await flush();
    expect(shown(before)).toBe(300);
    expect(toasts.at(-1)?.title).toBe('Plum tree could not be changed');
    error.mockRestore();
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
      const { result } = await repo.add('plantings', aCrop(plot.id));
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
