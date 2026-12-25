import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, readLayout, repo } from '@/db';
import type { Bed, Plot, Rect } from '@/domain/types';
import type { MapLayout } from '@/map';
import { aBed, aPlot } from '@/test/db';
import { flush, redo, scope, undo, useEdits } from './edits';
import { changeGround, moveAllIn, plotNow, resizePlot, thingsOutside, turnNorth } from './plot';

const toasts = vi.hoisted(() => [] as { title: string }[]);
vi.mock('@/ui/Toast', () => ({ showToast: (toast: { title: string }) => void toasts.push(toast) }));

const shape: Rect = { type: 'rect', x: 100, y: 100, w: 300, h: 120 };
const topLeft = { x: -1, y: -1 } as const;
const bottomRight = { x: 1, y: 1 } as const;
let ids: { plot: string; bed: string; tree: string };

const layoutNow = async (): Promise<MapLayout> => {
  const layout = await readLayout();
  if (!layout) throw new Error('No plot');
  return layout;
};
const plotIs = async () => (await db.plots.get(ids.plot)) as Plot;
const bedIs = async () => ((await db.beds.get(ids.bed)) as Bed).shape;
const treeIs = async () => {
  const tree = await db.trees.get(ids.tree);
  return tree && { x: tree.x, y: tree.y };
};
const steps = async () => (await db.editHistory.where({ scope }).toArray()).map((s) => s.label);
const shown = async () => plotNow(await plotIs(), useEdits.getState().plot);

beforeEach(async () => {
  await db.open();
  await repo.transaction('Set up', async (tx) => {
    const plot = await tx.add('plots', aPlot()); // 1000 × 500
    const bed = await tx.add('beds', aBed(plot.id, { shape }));
    const tree = await tx.add('trees', {
      plotId: plot.id,
      name: 'Plum tree',
      x: 700,
      y: 200,
      canopyRadiusCm: 150,
      heightCm: 300,
      evergreen: false,
    });
    ids = { plot: plot.id, bed: bed.id, tree: tree.id };
  });
});
afterEach(async () => {
  await flush();
  useEdits.setState({ plot: null });
  toasts.length = 0;
  await db.delete();
});

describe('another size for the plot', () => {
  const resize = async (
    w: number,
    h: number,
    stays: typeof topLeft | typeof bottomRight = topLeft,
  ) => resizePlot(await layoutNow(), { w, h }, { stays, turn: 0, isTyping: false });

  it('leaves everything where it is when the top left corner stays', async () => {
    await resize(1200, 450);
    await flush();
    expect(await plotIs()).toMatchObject({ widthCm: 1200, heightCm: 450 });
    expect(await bedIs()).toEqual(shape);
    expect(await treeIs()).toEqual({ x: 700, y: 200 });
  });

  it('moves everything along with the corner that stays, as one step to undo', async () => {
    const region: Rect = { type: 'rect', x: 0, y: 0, w: 100, h: 120 };
    const { result: crop } = await repo.add('plantings', {
      plotId: ids.plot,
      bedId: ids.bed,
      cropId: 'leek',
      methodId: 'plants',
      layout: 'rows',
      seasonYear: 2027,
      plan: {},
      actual: {},
      seed: 1,
      region,
    });
    await resize(1200, 450, bottomRight);
    await flush();
    expect(await db.plantings.get(crop.id)).toMatchObject({ bedId: ids.bed, region });
    expect(await bedIs()).toEqual({ ...shape, x: 300, y: 50 });
    expect(await treeIs()).toEqual({ x: 900, y: 150 });
    expect(await steps()).toEqual(['Change the plot']);
    await undo();
    expect(await plotIs()).toMatchObject({ widthCm: 1000, heightCm: 500 });
    expect(await bedIs()).toEqual(shape);
    expect(await treeIs()).toEqual({ x: 700, y: 200 });
    await redo();
    expect(await bedIs()).toEqual({ ...shape, x: 300, y: 50 });
  });

  it('is one step for several presses, and moves things once', async () => {
    const layout = await layoutNow();
    for (const w of [1010, 1020, 1030]) {
      resizePlot(layout, { w, h: 500 }, { stays: bottomRight, turn: 0, isTyping: false });
      expect((await shown()).widthCm).toBe(w);
    }
    await flush();
    expect(await steps()).toEqual(['Change the plot']);
    expect(await bedIs()).toEqual({ ...shape, x: 130 });
  });

  it('shows what is stored again once that is there, also after Undo', async () => {
    await resize(1200, 500);
    expect((await shown()).widthCm).toBe(1200);
    await flush();
    expect((await shown()).widthCm).toBe(1200);
    await undo();
    expect((await shown()).widthCm).toBe(1000);
  });

  it('is stored for a map that is turned as it is seen there', async () => {
    resizePlot(
      await layoutNow(),
      { w: 600, h: 1000 },
      { stays: topLeft, turn: 90, isTyping: false },
    );
    await flush();
    expect(await plotIs()).toMatchObject({ widthCm: 1000, heightCm: 600 });
    // The bottom left of the plot is at the top left, so all moves down with it.
    expect(await bedIs()).toEqual({ ...shape, y: 200 });
  });

  it('is never nothing, and never a farm', async () => {
    await resize(0, 99_999);
    await flush();
    expect(await plotIs()).toMatchObject({ widthCm: 100, heightCm: 10_000 });
  });

  it('gives an outline of its own the same room on the same side', async () => {
    const boundary = {
      type: 'polygon' as const,
      points: [
        [0, 0],
        [1000, 0],
        [900, 500],
        [0, 500],
      ] as [number, number][],
    };
    await repo.update('plots', ids.plot, { boundary }, 'Draw its outline');
    await resize(1100, 500, bottomRight);
    await flush();
    const points = (await plotIs()).boundary?.points ?? [];
    expect(Math.min(...points.map(([x]) => x))).toBe(0);
    expect(Math.max(...points.map(([x]) => x))).toBe(1100);
  });

  it('is put back with a word when it cannot be stored', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(repo, 'transaction').mockRejectedValueOnce(new Error('Full'));
    await resize(1200, 500);
    await flush();
    expect(toasts.map((t) => t.title)).toEqual(['The plot could not be changed']);
    expect((await shown()).widthCm).toBe(1000);
    error.mockRestore();
  });
});

describe('what reaches over the edge', () => {
  const outside = async () => thingsOutside(await layoutNow()).map((t) => t.name);

  it('is told of beds and trunks, and not of leaves', async () => {
    expect(await outside()).toEqual([]);
    resizePlot(await layoutNow(), { w: 750, h: 500 }, { stays: topLeft, turn: 0, isTyping: false });
    await flush();
    expect(await outside()).toEqual([]); // its leaves do, by a metre
    resizePlot(await layoutNow(), { w: 350, h: 500 }, { stays: topLeft, turn: 0, isTyping: false });
    await flush();
    expect(await outside()).toEqual(['Bed 1', 'Plum tree']);
  });

  it('is moved onto the plot in one step', async () => {
    resizePlot(await layoutNow(), { w: 350, h: 500 }, { stays: topLeft, turn: 0, isTyping: false });
    await flush();
    await moveAllIn();
    expect(await outside()).toEqual([]);
    expect(await bedIs()).toEqual({ ...shape, x: 50 });
    expect(await treeIs()).toEqual({ x: 350, y: 200 });
    expect(await steps()).toEqual(['Change the plot', 'Move things onto the plot']);
    await undo();
    expect(await bedIs()).toEqual(shape);
  });

  it('stays there while it is locked', async () => {
    await repo.update('beds', ids.bed, { locked: true });
    resizePlot(await layoutNow(), { w: 350, h: 500 }, { stays: topLeft, turn: 0, isTyping: false });
    await flush();
    await moveAllIn();
    expect(await outside()).toEqual(['Bed 1']);
    expect(await bedIs()).toEqual(shape);
    expect(await treeIs()).toEqual({ x: 350, y: 200 });
  });

  it('stays there, with a word, when it cannot be stored', async () => {
    resizePlot(await layoutNow(), { w: 350, h: 500 }, { stays: topLeft, turn: 0, isTyping: false });
    await flush();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(repo, 'transaction').mockRejectedValueOnce(new Error('Full'));
    await moveAllIn();
    expect(toasts.map((t) => t.title)).toEqual(['The plot could not be changed']);
    error.mockRestore();
  });
});

describe('north and the ground', () => {
  it('is where the compass says that the top of the map faces', async () => {
    turnNorth(await layoutNow(), 90, { turn: 0, isTyping: false });
    await flush();
    // The top is east, so north is on the left: a quarter turn against the clock.
    expect((await plotIs()).northBearingDeg).toBe(270);
    turnNorth(await layoutNow(), 90, { turn: 90, isTyping: false });
    await flush();
    expect((await plotIs()).northBearingDeg).toBe(180);
  });

  it('leaves the size as it is', async () => {
    turnNorth(await layoutNow(), 90, { turn: 0, isTyping: false });
    resizePlot(
      await layoutNow(),
      { w: 1100, h: 500 },
      { stays: topLeft, turn: 0, isTyping: false },
    );
    await flush();
    expect(await plotIs()).toMatchObject({ widthCm: 1100, northBearingDeg: 270 });
    expect(await steps()).toEqual(['Change the plot', 'Change the plot']);
  });

  it('is of another kind', async () => {
    await changeGround(await plotIs(), 'woodchip');
    expect((await plotIs()).ground).toBe('woodchip');
    await undo();
    expect((await plotIs()).ground).toBe('grass');
  });

  it('stays as it is, with a word, when it cannot be stored', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(repo, 'update').mockRejectedValueOnce(new Error('Full'));
    await changeGround(await plotIs(), 'woodchip');
    expect(toasts.map((t) => t.title)).toEqual(['The plot could not be changed']);
    expect((await plotIs()).ground).toBe('grass');
    error.mockRestore();
  });
});
