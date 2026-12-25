import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import type { Rect } from '@/domain/types';
import { type MapTarget, useMapStore } from '@/map';
import { aBed, aPlot } from '@/test/db';
import { useEdits } from '../edits';
import { RepeatPanel } from './RepeatPanel';

const rect = (x: number, y: number, w: number, h: number): Rect => ({ type: 'rect', x, y, w, h });
let target: MapTarget;
const names = async () => (await db.beds.toArray()).map((bed) => bed.name).sort();
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const copying = () => useEdits.getState().copying;

const open = async (onDone = () => {}) => {
  render(<RepeatPanel target={target} onDone={onDone} />);
  await screen.findByRole('button', { name: 'More: Beds down' });
};

beforeEach(async () => {
  await db.open();
  useMapStore.setState({ turn: 0 });
  await repo.transaction('Set up', async (tx) => {
    const { id: plotId } = await tx.add('plots', aPlot({ widthCm: 1000, heightCm: 600 }));
    const { id } = await tx.add('beds', aBed(plotId, { shape: rect(0, 0, 300, 120) }));
    await tx.add('beds', aBed(plotId, { name: 'Bed 2', shape: rect(0, 320, 300, 120) }));
    target = { kind: 'bed', id };
  });
});
afterEach(async () => {
  cleanup();
  await db.delete();
});

it('tells the map where the copies will be, and how many would lie on something', async () => {
  await open();
  expect(copying()).toMatchObject({
    shapes: [rect(340, 0, 300, 120)],
    covered: 0,
    label: 'Add 1 bed',
  });
  press('Less: Beds across');
  press('More: Beds down');
  press('More: Beds down');
  expect(copying()).toMatchObject({
    shapes: [rect(0, 160, 300, 120), rect(0, 320, 300, 120)],
    covered: 1,
    label: 'Add 2 beds',
  });
  cleanup();
  expect(copying()).toBeNull();
});

it('has no more in a row than fit on the plot', async () => {
  await open();
  for (let i = 0; i < 9; i++) press('More: Beds across');
  for (let i = 0; i < 9; i++) press('More: Beds down');
  // Three of 300 and four of 120, with 40 between them, on 1000 by 600.
  expect(copying()?.label).toBe('Add 11 beds');
});

it('makes them once, also for a finger that taps twice', async () => {
  const onDone = vi.fn();
  await open(onDone);
  await Promise.all([copying()?.make(), copying()?.make()]);
  // They are made by now, but the button can be there a moment longer.
  await copying()?.make();
  expect(onDone).toHaveBeenCalledOnce();
  expect(await names()).toEqual(['Bed 1', 'Bed 2', 'Bed 3']);
});

it('can be tried again when it did not work', async () => {
  await open();
  const failure = vi.spyOn(repo, 'transaction').mockRejectedValueOnce(new Error('Full'));
  await expect(copying()?.make()).rejects.toThrow('Full');
  failure.mockRestore();
  await copying()?.make();
  expect(await names()).toEqual(['Bed 1', 'Bed 2', 'Bed 3']);
});
