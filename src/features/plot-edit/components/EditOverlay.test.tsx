import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { db, readLayout, repo } from '@/db';
import { buildScene, type MapLayout, useMapStore } from '@/map';
import { aPlot } from '@/test/db';
import { EditOverlay } from './EditOverlay';

vi.mock('@/app/shell', async (original) => ({
  ...(await original<object>()),
  Mode: ({ aside, children }: { aside: ReactNode; children: ReactNode }) => [aside, children],
  ModeSheet: ({ open, title }: { open: boolean; title: string }) => open && <h2>{title}</h2>,
}));

/** As in Chrome on Android: Back goes to the newest watcher, and each hears of it once. */
const watchers: EventTarget[] = [];
class Watcher extends EventTarget {
  constructor() {
    super();
    watchers.push(this);
  }
  destroy() {
    const at = watchers.indexOf(this);
    if (at >= 0) watchers.splice(at, 1);
  }
}
const goBack = () => act(async () => void watchers.pop()?.dispatchEvent(new Event('close')));

beforeEach(async () => {
  vi.stubGlobal('CloseWatcher', Watcher);
  await db.open();
  await repo.add('plots', aPlot());
  useMapStore.getState().setMode('edit');
});
afterEach(async () => {
  cleanup();
  useMapStore.getState().setMode('view');
  vi.unstubAllGlobals();
  await db.delete();
});

it('goes one step back at a time on a phone: out of a sheet, and then out of the mode', async () => {
  const layout = (await readLayout()) as MapLayout;
  render(<EditOverlay scene={buildScene({ layout, date: '2026-06-01' })} />);
  fireEvent.click(screen.getByRole('button', { name: 'Add' }));
  expect(screen.getByRole('heading', { name: 'Add to the plot' })).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'The plot' }));
  expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['The plot']);
  await goBack();
  expect(screen.queryByRole('heading')).toBeNull();
  expect(useMapStore.getState().mode).toBe('edit');
  await goBack();
  await vi.waitFor(() => expect(useMapStore.getState().mode).toBe('view'));
});
