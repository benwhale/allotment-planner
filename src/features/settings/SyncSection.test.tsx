import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import { aBed, aPlot } from '@/test/db';
import { SyncSection } from './SyncSection';

const showToast = vi.hoisted(() => vi.fn());
vi.mock('@/ui/Toast', () => ({ showToast }));

beforeEach(async () => {
  await db.open();
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new TypeError('offline'))),
  );
});
afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  await db.delete();
});

it('says so when there is no signal, and stays unpaired', async () => {
  await repo.add('plots', aPlot());
  render(<SyncSection />);
  fireEvent.click(await screen.findByRole('button', { name: 'Start with this device' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/can’t be reached/);
  expect(await repo.getSetting('sync')).toBeNull();
});

it('checks a pairing code before it asks anyone', async () => {
  render(<SyncSection />);
  fireEvent.click(await screen.findByRole('button', { name: 'Join with a pairing code' }));
  fireEvent.change(await screen.findByLabelText('Pairing code'), { target: { value: 'ABC' } });
  fireEvent.click(screen.getByRole('button', { name: 'Replace and join' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/not a pairing code/);
  expect(fetch).not.toHaveBeenCalled();
});

it('lists what was set aside, and puts it back', async () => {
  const { result: plot } = await repo.add('plots', aPlot());
  const { result: bed } = await repo.add('beds', aBed(plot.id, { name: 'Later name' }));
  await repo.setSetting('sync', { code: 'x', cursor: '', lastSyncedAt: null });
  await db.syncClashes.add({
    table: 'beds',
    rowId: bed.id,
    at: Date.now(),
    keys: ['name'],
    values: { name: 'Earlier name' },
  } as never);
  render(<SyncSection />);
  fireEvent.click(await screen.findByRole('button', { name: 'See 1 change set aside' }));
  expect(screen.getByText(/A change to a bed, “Earlier name”/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Put it back' }));
  await waitFor(async () => expect((await db.beds.get(bed.id))?.name).toBe('Earlier name'));
  await waitFor(() => expect(screen.queryByText(/Earlier name/)).toBeNull());
});
