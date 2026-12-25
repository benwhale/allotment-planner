import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import { aBed, aPlot } from '@/test/db';
import { BackupCard } from './components/BackupCard';
import { SetupCard } from './components/SetupCard';
import { WelcomeScreen } from './components/WelcomeScreen';
import { templates } from './model/templates';
import { setSoil, startFrom } from './writes';

const showToast = vi.hoisted(() => vi.fn());
vi.mock('@/ui/Toast', () => ({ showToast }));

let plotId: string;
beforeEach(async () => {
  await db.open();
  plotId = (await repo.add('plots', aPlot())).result.id;
  await repo.add('beds', aBed(plotId));
});
afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  showToast.mockClear();
  await db.delete();
});

const show = (node: React.ReactNode) => render(<MemoryRouter>{node}</MemoryRouter>);
const live = async (table: 'beds' | 'areas') =>
  (await db[table].toArray()).filter(({ deletedAt }) => deletedAt === null);

describe('another layout', () => {
  it('takes the place of the one that is there, as one step to undo', async () => {
    const half = templates.find(({ id }) => id === 'half');
    if (!half) throw new Error('There is no half plot');
    const historyId = await startFrom(half);
    expect(await live('beds')).toHaveLength(half.beds.length);
    expect(await db.plots.get(plotId)).toMatchObject({ widthCm: 500, heightCm: 2500 });
    if (historyId === null) throw new Error('It left no step');
    expect(await repo.undo({ historyId })).toMatchObject({ ok: true });
    expect((await live('beds')).map(({ name }) => name)).toEqual(['Bed 1']);
    expect(await db.plots.get(plotId)).toMatchObject({ widthCm: 1000, heightCm: 500 });
  });

  it('is put there once, however often it is tapped', async () => {
    await repo.setSetting('onboardingChecklist', { welcome: false });
    const steps = await db.editHistory.count();
    render(
      <MemoryRouter initialEntries={['/welcome/start']}>
        <Routes>
          <Route path="/welcome/:step" element={<WelcomeScreen />} />
          <Route path="/plot" element={<p>The plot</p>} />
        </Routes>
      </MemoryRouter>,
    );
    const half = await screen.findByRole('button', { name: /^A half plot/ });
    fireEvent.click(half);
    fireEvent.click(half);
    expect(await screen.findByText('The plot')).toBeTruthy();
    await waitFor(() => expect(showToast).toHaveBeenCalledTimes(1));
    expect(await db.editHistory.count()).toBe(steps + 1);
    expect(await repo.getSetting('onboardingChecklist')).toEqual({ welcome: true });
  });
});

describe('the soil', () => {
  it('goes to every bed that was not given another one', async () => {
    await repo.add('beds', aBed(plotId, { name: 'Herbs', soil: 'compost-mix' }));
    await setSoil('clay');
    const beds = (await db.beds.toArray()).map(({ name, soil }) => [name, soil]);
    expect(Object.fromEntries(beds)).toEqual({ 'Bed 1': 'clay', Herbs: 'compost-mix' });
    // And to those that are added later.
    expect((await db.plots.get(plotId))?.defaults.soil).toBe('clay');
  });
});

describe('the list on Today', () => {
  it('shows one thing first, and can be put away', async () => {
    show(<SetupCard />);
    expect(await screen.findByText('Put it on your home screen')).toBeTruthy();
    expect(screen.queryByText('Make a first backup')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Show \d more$/ }));
    expect(screen.getByText('Make a first backup')).toBeTruthy();
    // The weather asks for that, on the same page.
    expect(screen.queryByText('Say where your plot is')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Put this list away' }));
    await waitFor(() => expect(screen.queryByText('Set up')).toBeNull());
    expect(await repo.getSetting('onboardingChecklist')).toMatchObject({ hidden: true });
  });
});

describe('the reminder of a backup', () => {
  it('comes after a week, and again a week after "Later"', async () => {
    const DAY = 86_400_000;
    const start = Date.now();
    vi.useFakeTimers({ toFake: ['Date'], now: start + 6 * DAY });
    const { unmount } = show(<BackupCard />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText('Time for a backup')).toBeNull();
    unmount();

    vi.setSystemTime(start + 8 * DAY);
    show(<BackupCard />);
    expect(await screen.findByText('Time for a backup')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    await waitFor(() => expect(screen.queryByText('Time for a backup')).toBeNull());
    cleanup();

    vi.setSystemTime(start + 16 * DAY);
    show(<BackupCard />);
    expect(await screen.findByText('Time for a backup')).toBeTruthy();
  });
});
