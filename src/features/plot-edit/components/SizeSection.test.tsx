import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import type { Rect } from '@/domain/types';
import { type MapTarget, useMapStore } from '@/map';
import { aBed, aPlot } from '@/test/db';
import { flush, scope } from '../edits';
import { SizeSection } from './SizeSection';

vi.mock('@/ui/Toast', () => ({ showToast: () => {} }));

const shape: Rect = { type: 'rect', x: 180, y: 100, w: 120, h: 300 };
let bed: MapTarget;

beforeEach(async () => {
  await db.open();
  const { result: plot } = await repo.add('plots', aPlot());
  bed = { kind: 'bed', id: (await repo.add('beds', aBed(plot.id, { shape }))).result.id };
});
afterEach(async () => {
  await flush();
  useMapStore.getState().clearDrafts();
  await db.delete();
});

const field = (name: string) =>
  screen.findByRole<HTMLInputElement>('textbox', { name: new RegExp(`^${name}`) });
const press = (name: string) => {
  const button = screen.getByRole('button', { name });
  button.focus();
  fireEvent.click(button);
};
const stored = async () => (await db.beds.get(bed.id))?.shape;
const steps = async () => (await db.editHistory.where({ scope }).toArray()).map((s) => s.label);

describe('the numbers in the sheet', () => {
  it('leave a bed as it is when one of them is rubbed out figure by figure', async () => {
    const { unmount } = render(<SizeSection target={bed} />);
    const across = await field('Across');
    expect(across.value).toBe('1.2');
    across.focus();
    for (const value of ['1.', '1', '']) fireEvent.change(across, { target: { value } });
    expect(across.value).toBe('');
    // The sheet closes under the field, and what is pending is saved.
    unmount();
    await flush();
    expect(await steps()).toEqual([]);
    expect(await stored()).toEqual(shape);
  });

  it('are one step to undo when more and less follow each other closely', async () => {
    render(<SizeSection target={bed} />);
    const across = await field('Across');
    for (const way of ['More', 'More', 'More', 'Less']) press(`${way}: Across`);
    expect(across.value).toBe('1.4');
    expect(await steps()).toEqual([]);
    await vi.waitFor(async () => expect(await steps()).toEqual(['Resize Bed 1']), 2000);
    expect(await stored()).toEqual({ ...shape, w: 140 });
  });
});
