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

  describe('go on from what a typed number means when a step follows it at once', () => {
    const typed = async (value: string) => {
      render(<SizeSection target={bed} />);
      const across = await field('Across');
      across.focus();
      fireEvent.change(across, { target: { value } });
      return across;
    };
    const more = () => screen.getByRole('button', { name: 'More: Across' });
    const width = async () => {
      await flush();
      return ((await stored()) as Rect).w;
    };

    it('with a quick tap', async () => {
      const across = await typed('282');
      fireEvent.click(more());
      expect(across.value).toBe('2.92');
      expect(await width()).toBe(292);
      fireEvent.click(more());
      expect(await width()).toBe(302);
    });

    it('with a finger that stays down', async () => {
      const across = await typed('282');
      const shown = () => Number(across.value);
      const isAt = (least: number) => expect(shown() >= least && shown() < 9).toBe(true);
      fireEvent.pointerDown(more(), { pointerType: 'touch' });
      // Longer than a tap, and then so long that the steps follow each other.
      await vi.waitFor(() => isAt(2.92), 2000);
      await vi.waitFor(() => isAt(3.12), 2000);
      fireEvent.pointerUp(more(), { pointerType: 'touch' });
      isAt(3.12);
      expect(await width()).toBe(Math.round(shown() * 100));
    });

    it('but not for a finger that goes on to scroll the sheet', async () => {
      const across = await typed('282');
      fireEvent.pointerDown(more(), { pointerType: 'touch' });
      await vi.waitFor(() => expect(across.value).toBe('2.92'));
      fireEvent.pointerCancel(more(), { pointerType: 'touch' });
      expect(across.value).toBe('2.82');
      fireEvent.keyDown(across, { key: 'Enter' });
      fireEvent.pointerUp(document.body, { pointerType: 'touch' }); // the next tap, somewhere else
      expect(await width()).toBe(282);

      fireEvent.pointerDown(more(), { pointerType: 'touch' });
      await vi.waitFor(() => expect(across.value).toBe('2.92'));
      fireEvent.pointerCancel(more(), { pointerType: 'touch' });
      across.focus();
      fireEvent.change(across, { target: { value: '282' } });
      fireEvent.keyDown(across, { key: 'Enter' });
      fireEvent.pointerUp(document.body, { pointerType: 'touch' });
      expect(await width()).toBe(282);
    });

    it('with a key', async () => {
      const across = await typed('282');
      fireEvent.keyDown(across, { key: 'ArrowDown' });
      expect(across.value).toBe('2.72');
      expect(await width()).toBe(272);
      const left = await field('From the left');
      left.focus();
      fireEvent.change(left, { target: { value: '282' } });
      fireEvent.keyDown(left, { key: 'Home' });
      expect(left.value).toBe('0');
      await flush();
      expect((await stored()) as Rect).toMatchObject({ x: 0 });
    });

    it('and a length in metres stays one when a step takes it past the plot', async () => {
      const { widthCm = 0, heightCm = 0 } = (await db.plots.toCollection().first()) ?? {};
      const longest = Math.max(widthCm, heightCm) / 100;
      const across = await typed(String(longest));
      fireEvent.click(more());
      expect(across.value).toBe(String(longest + 0.1));
    });

    it('but not after the field was emptied', async () => {
      const across = await typed('282');
      fireEvent.change(across, { target: { value: '' } });
      fireEvent.click(more());
      expect(across.value).toBe('1.3');
      expect(await width()).toBe(130);
    });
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
