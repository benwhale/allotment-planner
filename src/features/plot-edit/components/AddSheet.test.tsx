import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { db, readLayout, repo } from '@/db';
import type { MapLayout } from '@/map';
import { aPlot } from '@/test/db';
import { AddSheet } from './AddSheet';

// A sheet that has been closed is still there while it slides away, and can be tapped.
vi.mock('@/app/shell', async (original) => ({
  ...(await original<object>()),
  ModeSheet: ({ children }: { children: ReactNode }) => children,
}));

beforeEach(async () => {
  await db.open();
  await repo.add('plots', aPlot());
});
afterEach(() => db.delete());

it('adds one thing for two taps, though the list is still there for the second', async () => {
  const layout = (await readLayout()) as MapLayout;
  const onClose = vi.fn();
  const list = (open: boolean) => <AddSheet open={open} onClose={onClose} layout={layout} />;
  const { rerender } = render(list(true));
  const shed = await screen.findByRole('button', { name: /^Shed/ });
  fireEvent.click(shed);
  expect(onClose).toHaveBeenCalledOnce();
  rerender(list(false));
  fireEvent.click(shed);
  const names = async () => (await db.structures.toArray()).map(({ name }) => name);
  await vi.waitFor(async () => expect(await names()).toContain('Shed'));
  // What the second tap would have added comes right after the first.
  await new Promise((done) => setTimeout(done, 100));
  expect(await names()).toEqual(['Shed']);
});
