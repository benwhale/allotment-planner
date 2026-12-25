import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, repo, useLayout } from '@/db';
import type { Bed, Plot } from '@/domain/types';
import { useMapStore } from '@/map';
import { aBed, aPlot } from '@/test/db';
import { flush, useEdits } from '../edits';
import { PlotSheet } from './PlotSheet';

vi.mock('@/ui/Toast', () => ({ showToast: () => {} }));
vi.mock('@/app/shell', async (original) => ({
  ...(await original<object>()),
  ModeSheet: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

let ids: { plot: string; bed: string };

beforeEach(async () => {
  await db.open();
  const { result: plot } = await repo.add('plots', aPlot()); // 10 by 5 metres
  const shape = { type: 'rect', x: 600, y: 100, w: 300, h: 120 } as const;
  const { result: bed } = await repo.add('beds', aBed(plot.id, { shape }));
  ids = { plot: plot.id, bed: bed.id };
});
afterEach(async () => {
  cleanup();
  await flush();
  useMapStore.setState({ turn: 0 });
  useEdits.setState({ plot: null });
  await db.delete();
});

function Sheet() {
  const layout = useLayout();
  return layout && <PlotSheet open onClose={() => {}} layout={layout} />;
}
const field = (name: RegExp) => screen.findByRole<HTMLInputElement>('textbox', { name });
const type = async (name: RegExp, value: string) => {
  const input = await field(name);
  input.focus();
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: 'Enter' });
  await flush();
};
const pick = async (name: string, value: string) =>
  fireEvent.change(await screen.findByRole('combobox', { name }), { target: { value } });
const plotIs = async () => (await db.plots.get(ids.plot)) as Plot;
const bedIs = async () => ((await db.beds.get(ids.bed)) as Bed).shape;

describe('the plot', () => {
  it('is as large as the tape says, in metres or in centimetres', async () => {
    render(<Sheet />);
    await type(/^Across/, '12.5');
    expect(await plotIs()).toMatchObject({ widthCm: 1250, heightCm: 500 });
    await type(/^Down/, '640');
    expect(await plotIs()).toMatchObject({ widthCm: 1250, heightCm: 640 });
    // Longer than it is by far, and still metres.
    await type(/^Down/, '30');
    expect(await plotIs()).toMatchObject({ widthCm: 1250, heightCm: 3000 });
    expect(await bedIs()).toMatchObject({ x: 600, y: 100 });
  });

  it('grows on the side that is away from the corner that stays', async () => {
    render(<Sheet />);
    await pick('Corner that stays where it is', '1 1');
    await type(/^Across/, '11');
    expect(await bedIs()).toMatchObject({ x: 700, y: 100 });
  });

  it('is told across and down as the map shows it', async () => {
    useMapStore.setState({ turn: 90 });
    render(<Sheet />);
    expect((await field(/^Across/)).value).toBe('5');
    expect((await field(/^Down/)).value).toBe('10');
  });

  it('says what stands over its edge, and moves it back', async () => {
    render(<Sheet />);
    await type(/^Across/, '8');
    expect(await screen.findByText(/^Bed 1 does not stand wholly/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Move onto the plot' }));
    await waitFor(() => expect(screen.queryByText(/does not stand wholly/)).toBeNull());
    expect(await bedIs()).toMatchObject({ x: 500, y: 100 });
  });

  it('leaves what is locked over its edge, and says how to move it', async () => {
    await repo.update('beds', ids.bed, { locked: true });
    render(<Sheet />);
    await type(/^Across/, '8');
    expect(await screen.findByText(/Unlock it to move it, or make the plot larger/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Move onto the plot' })).toBeNull();
  });

  it('keeps a number that was half typed when it was closed', async () => {
    const { unmount } = render(<Sheet />);
    fireEvent.change(await field(/^Across/), { target: { value: '12' } });
    unmount(); // a field that is taken away does not say that it has lost the focus
    await waitFor(async () => expect((await plotIs()).widthCm).toBe(1200));
  });

  it('names a few of the things over its edge, and counts the rest', async () => {
    const shape = { type: 'rect', x: 900, y: 0, w: 100, h: 50 } as const;
    for (const n of [2, 3, 4, 5, 6]) {
      await repo.add('beds', aBed(ids.plot, { name: `Bed ${n}`, shape: { ...shape, y: n * 50 } }));
    }
    render(<Sheet />);
    await type(/^Across/, '7');
    expect(await screen.findByText(/^(Bed \d, ){3}Bed \d and 2 more do not stand/)).toBeTruthy();
  });

  it('has its north where a compass says', async () => {
    render(<Sheet />);
    expect(await screen.findByText(/about north, so north is at the top/)).toBeTruthy();
    await type(/^The top of the map faces/, '90');
    expect(await screen.findByText(/about east, so north is on the left/)).toBeTruthy();
    expect((await plotIs()).northBearingDeg).toBe(270);
  });

  it('has another ground', async () => {
    render(<Sheet />);
    await pick('What lies between the beds', 'gravel');
    await waitFor(async () => expect((await plotIs()).ground).toBe('gravel'));
  });
});
