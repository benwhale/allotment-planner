import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import { bounds } from '@/domain/geometry';
import type { Bed, Polygon, Rect } from '@/domain/types';
import { type MapTarget, useMapStore } from '@/map';
import { aBed, aPlot } from '@/test/db';
import { flush, scope, useEdits } from '../edits';
import { ShapeSection } from './ShapeSection';

vi.mock('@/ui/Toast', () => ({ showToast: () => {} }));

const shape: Rect = { type: 'rect', x: 180, y: 100, w: 120, h: 300 };
let bed: MapTarget;

beforeEach(async () => {
  await db.open();
  const { result: plot } = await repo.add('plots', aPlot());
  bed = { kind: 'bed', id: (await repo.add('beds', aBed(plot.id, { shape }))).result.id };
});
afterEach(async () => {
  cleanup();
  await flush();
  useMapStore.getState().clearDrafts();
  useEdits.setState({ freed: null, corner: null });
  await db.delete();
});

const choose = async (name: string) => fireEvent.click(await screen.findByRole('radio', { name }));
const side = (letter: string) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: `Side ${letter} (m)` });
const sides = () =>
  screen
    .getAllByRole<HTMLInputElement>('textbox', { name: /^Side/ })
    .map(({ value }) => Number(value));
const type = (letter: string, value: string) => {
  side(letter).focus();
  fireEvent.change(side(letter), { target: { value } });
  fireEvent.keyDown(side(letter), { key: 'Enter' });
};
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const pick = (name: string, value: string) =>
  fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
const note = () => screen.getByRole('status').textContent;
const stored = async () => {
  await flush();
  return ((await db.beds.get(bed.id)) as Bed).shape;
};
const corners = async () => ((await stored()) as Polygon).points;

describe('an L-shape', () => {
  it('gets the length of every side from the tape, whichever is typed first', async () => {
    render(<ShapeSection target={bed} />);
    await choose('L-shape');
    // Across, down, back, down again, across the foot, and up.
    expect(sides()).toEqual([1.2, 1.5, 0.6, 1.5, 0.6, 3]);
    type('C', '0.8');
    expect(sides()).toEqual([1.2, 1.5, 0.8, 1.5, 0.4, 3]);
    type('E', '0.6');
    expect(sides()).toEqual([1.4, 1.5, 0.8, 1.5, 0.6, 3]);
    type('B', '1.1');
    expect(sides()).toEqual([1.4, 1.1, 0.8, 1.9, 0.6, 3]);
    expect(await corners()).toEqual([
      [180, 100],
      [320, 100],
      [320, 210],
      [240, 210],
      [240, 400],
      [180, 400],
    ]);
  });

  it('says which side had to give way to the one that was typed last', async () => {
    render(<ShapeSection target={bed} />);
    await choose('L-shape');
    expect(note()).toBe('Measure each side, and type it in.');
    type('A', '1.4');
    type('C', '0.8'); // it says so already
    expect(note()).toBe('Measure each side, and type it in.');
    // A is as long as C and E together, and a tape is never quite right.
    type('E', '0.5');
    expect(sides()).toEqual([1.3, 1.5, 0.8, 1.5, 0.5, 3]);
    expect(note()).toBe('Side A is 1.3 m now, to fit side E.');
    pick('Missing corner', '-1 -1');
    expect(note()).toBe('Measure each side, and type it in.');
  });

  it('keeps its sides, and says so, when one is to be nothing', async () => {
    render(<ShapeSection target={bed} />);
    await choose('L-shape');
    type('A', '0');
    expect(sides()).toEqual([1.2, 1.5, 0.6, 1.5, 0.6, 3]);
    expect(note()).toBe("Side A can't be 0 m. Change another first.");
  });

  it('is as it was while half a number is no length for a side', async () => {
    render(<ShapeSection target={bed} />);
    await choose('L-shape');
    side('A').focus();
    fireEvent.change(side('A'), { target: { value: '1' } });
    expect(sides()).toEqual([1, 1.5, 0.4, 1.5, 0.6, 3]);
    // On the way to 0.9: with nothing before the point there is no L.
    fireEvent.change(side('A'), { target: { value: '0' } });
    expect(sides()).toEqual([0, 1.5, 0.6, 1.5, 0.6, 3]);
    type('A', '0.9');
    expect(sides()).toEqual([0.9, 1.5, 0.3, 1.5, 0.6, 3]);
  });

  it('comes back as it was after a look at the other shapes', async () => {
    render(<ShapeSection target={bed} />);
    await choose('L-shape');
    pick('Missing corner', '-1 1');
    type('A', '1.5');
    const before = await corners();
    const steps = await db.editHistory.count();
    for (const name of ['Round', 'Rectangle', 'Odd', 'Round', 'L-shape']) await choose(name);
    await vi.waitFor(() => expect(useEdits.getState().isPending).toBe(false));
    expect(await corners()).toEqual(before);
    expect(await db.editHistory.count()).toBe(steps);
  });

  it('has its missing corner where the plot has it', async () => {
    render(<ShapeSection target={bed} />);
    await choose('L-shape');
    pick('Missing corner', '-1 -1');
    expect(await corners()).not.toContainEqual([180, 100]);
    expect(bounds(await stored())).toEqual({ x: 180, y: 100, w: 120, h: 300 });
    pick('Missing corner', '1 1');
    await choose('Rectangle');
    expect(await stored()).toEqual(shape);
  });
});

describe('an odd shape', () => {
  it('has corners that the arrows move one at a time', async () => {
    render(<ShapeSection target={bed} />);
    await choose('Odd');
    expect(useEdits.getState().corner).toBe(1);
    press('Move the corner right by 10 cm');
    press('Move the corner right by 10 cm');
    pick('Corner', '2');
    press('Move the corner down by 10 cm');
    expect(await corners()).toEqual([
      [180, 100],
      [320, 100],
      [300, 410],
      [180, 400],
    ]);
    const labels = (await db.editHistory.where({ scope }).toArray()).map((step) => step.label);
    expect(labels).toEqual(Array(3).fill('Change the shape of Bed 1'));
  });

  it('gets and loses corners', async () => {
    render(<ShapeSection target={bed} />);
    await choose('Odd');
    press('Add a corner'); // in the longest side, B
    expect(sides()).toEqual([1.2, 1.5, 1.5, 1.2, 3]);
    expect(useEdits.getState().corner).toBe(2);
    press('Move the corner right by 10 cm');
    expect(await corners()).toContainEqual([310, 250]);
    press('Remove the corner');
    expect(await corners()).toHaveLength(4);
    press('Remove the corner');
    expect(await corners()).toHaveLength(3);
    const remove = screen.getByRole('button', { name: 'Remove the corner' });
    expect((remove as HTMLButtonElement).disabled).toBe(true);
  });

  it('comes of an L-shape without another change, so that its corners need not be square', async () => {
    render(<ShapeSection target={bed} />);
    await choose('L-shape');
    const before = await corners();
    await choose('Odd');
    expect(screen.queryByRole('combobox', { name: 'Missing corner' })).toBeNull();
    pick('Corner', '0');
    press('Move the corner left by 10 cm');
    expect(await corners()).toEqual([[170, 100], ...before.slice(1)]);
  });

  it('is told apart on the map by the corner that is chosen, while the section is there', async () => {
    const { unmount } = render(<ShapeSection target={bed} />);
    await choose('Odd');
    pick('Corner', '3');
    expect(useEdits.getState().corner).toBe(3);
    unmount();
    expect(useEdits.getState().corner).toBeNull();
  });
});

describe('trying one shape after another', () => {
  it('leaves the crops alone until something else is done', async () => {
    const { plotId } = (await db.beds.get(bed.id)) as Bed;
    const region: Rect = { type: 'rect', x: 0, y: 0, w: 120, h: 60 };
    const { result: crop } = await repo.add('plantings', {
      plotId,
      bedId: bed.id,
      cropId: 'leek',
      methodId: 'plants',
      layout: 'rows',
      seasonYear: 2027,
      plan: {},
      actual: {},
      seed: 1,
      region,
    });
    render(<ShapeSection target={bed} />);
    await choose('Round');
    await new Promise((resolve) => setTimeout(resolve, 700)); // longer than between two presses
    await choose('Rectangle');
    expect(await stored()).toEqual(shape);
    expect(await db.plantings.get(crop.id)).toEqual(crop);

    // The end of the bed is no part of a round one.
    await choose('Round');
    expect(await stored()).toMatchObject({ type: 'circle' });
    expect((await db.plantings.get(crop.id))?.bedId).toBeNull();
  });

  it('makes each of them of the bed as it was, whichever was tried before', async () => {
    render(<ShapeSection target={bed} />);
    await choose('Round');
    await choose('Odd');
    expect(await corners()).toEqual([
      [180, 100],
      [300, 100],
      [300, 400],
      [180, 400],
    ]);
  });
});

describe('a round one', () => {
  it('is as wide as the narrower way, in the same middle', async () => {
    render(<ShapeSection target={bed} />);
    await choose('Round');
    expect(await stored()).toEqual({ type: 'circle', cx: 240, cy: 250, r: 60 });
    expect(screen.queryByRole('textbox', { name: /^Side/ })).toBeNull();
  });
});
