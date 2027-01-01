import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, exportBackup, readBackup, repo } from '@/db';
import { aBed, aPlot } from '@/test/db';
import { BackupCard } from './components/BackupCard';
import { InstallHelp } from './components/InstallHelp';
import { SetupCard } from './components/SetupCard';
import { SetupSection } from './components/SetupSection';
import { SoilScreen } from './components/SoilScreen';
import { WelcomeScreen } from './components/WelcomeScreen';
import { isInstalled } from './install';
import { templates } from './model/templates';
import { check, setSoil, startFrom } from './writes';

const showToast = vi.hoisted(() => vi.fn());
vi.mock('@/ui/Toast', () => ({ showToast }));

/** A device on which the app was just opened for the first time, with a bit of everything. */
let plotId: string;
beforeEach(async () => {
  await db.open();
  const made = await repo.transaction(
    'Starter plot',
    async (tx) => {
      const { id } = await tx.add('plots', aPlot());
      const { id: bedId } = await tx.add('beds', aBed(id));
      const shape = { type: 'rect', x: 0, y: 200, w: 100, h: 50 } as const;
      await tx.add('areas', { plotId: id, name: 'Hedge', kind: 'hedge', shape, z: 0 });
      await tx.add('structures', { plotId: id, name: 'Shed', kind: 'shed', shape, z: 0 });
      await tx.add('trees', {
        plotId: id,
        name: 'Apple',
        x: 500,
        y: 300,
        canopyRadiusCm: 100,
        heightCm: 250,
        evergreen: false,
      });
      await tx.add('plantings', {
        plotId: id,
        bedId,
        cropId: 'leek',
        methodId: 'plants',
        layout: 'rows',
        seasonYear: 2026,
        plan: {},
        actual: { plantOut: '2026-07-01' },
        seed: 1,
      });
      return id;
    },
    { undoable: false },
  );
  plotId = made.result;
  await repo.setSetting('onboardingChecklist', { welcome: false });
});
afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  showToast.mockClear();
  await db.delete();
});

/** What the browser says of itself, until the end of the test. */
const pretend = (facts: Partial<Record<(typeof FACTS)[number], unknown>>) => {
  for (const [name, value] of Object.entries(facts)) {
    Object.defineProperty(navigator, name, { value, configurable: true });
  }
};
const FACTS = ['userAgent', 'maxTouchPoints', 'standalone', 'canShare', 'share'] as const;
afterEach(() => {
  for (const name of FACTS) Reflect.deleteProperty(navigator, name);
  vi.restoreAllMocks();
});

const show = (node: React.ReactNode) => render(<MemoryRouter>{node}</MemoryRouter>);
const onTheMap = ['beds', 'plantings', 'areas', 'structures', 'trees'] as const;
/** How many there are of each, and what they are. */
const live = async (table: (typeof onTheMap)[number]) =>
  (await db.table<Row>(table).toArray())
    .filter(({ deletedAt }) => deletedAt === null)
    .map(({ updatedAt: _, rev: __, ...row }) => row);
type Row = { deletedAt: number | null; updatedAt: number; rev: number; name?: string };
const everything = () => Promise.all(onTheMap.map(live));

const half = templates.find(({ id }) => id === 'half') as (typeof templates)[number];
const openWelcome = () =>
  render(
    <MemoryRouter initialEntries={['/welcome/start']}>
      <Routes>
        <Route path="/welcome/:step" element={<WelcomeScreen />} />
        <Route path="/plot" element={<p>The plot</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe('another layout', () => {
  it('takes the place of all that the app came with, as one step to undo', async () => {
    const before = await everything();
    expect(before.map((rows) => rows.length)).toEqual([1, 1, 1, 1, 1]);
    const historyId = await startFrom(half);
    const after = await everything();
    expect(after.map((rows) => rows.length)).toEqual([half.beds.length, 0, 0, 0, 0]);
    expect(await db.plots.get(plotId)).toMatchObject({ widthCm: 500, heightCm: 2500 });
    if (historyId === null) throw new Error('It left no step');
    expect(await repo.undo({ historyId })).toMatchObject({ ok: true });
    expect(await everything()).toEqual(before);
    expect(await db.plots.get(plotId)).toMatchObject({ widthCm: 1000, heightCm: 500 });
  });

  it('is put there once, however often it is tapped', async () => {
    openWelcome();
    const button = await screen.findByRole('button', { name: /^A half plot/ });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(await screen.findByText('The plot')).toBeTruthy();
    await waitFor(() => expect(showToast).toHaveBeenCalledTimes(1));
    expect(await db.editHistory.count()).toBe(1);
    expect(await repo.getSetting('onboardingChecklist')).toEqual({ welcome: true });
  });

  it('is out of reach of the Undo and Redo buttons of the map editor', async () => {
    const scope = 'layout';
    const historyId = await startFrom(half);
    expect(await repo.undo({ scope })).toEqual({ ok: false, reason: 'nothing' });
    await repo.undo({ historyId: historyId ?? 0 });
    expect(await repo.redo({ scope })).toEqual({ ok: false, reason: 'nothing' });
  });
});

describe('a plot that is somebody’s already', () => {
  const staysAsItIs = async () => {
    const before = await everything();
    expect(await startFrom(half)).toBeNull();
    expect(await everything()).toEqual(before);
    openWelcome();
    expect(await screen.findByText('The plot')).toBeTruthy();
  };

  it('is kept when anything was entered', async () => {
    const { result } = await repo.add('notes', { text: 'Slugs', date: '2027-01-01' });
    await repo.remove('notes', result.id);
    // An update of the app may clear the history, but not that.
    await db.editHistory.clear();
    await staysAsItIs();
  });

  it('is kept when it came out of a backup', async () => {
    const backup = readBackup(JSON.stringify(await exportBackup(db, Date.now())));
    await repo.importBackup(backup, 'replace');
    await staysAsItIs();
  });

  it('is kept when something is entered at the same moment', async () => {
    const enter = () => repo.add('notes', { text: 'Slugs', date: '2027-01-01' });
    const [, tooLate] = await Promise.all([enter(), startFrom(half)]);
    expect(tooLate).toBeNull();
    // The other way round, the layout is there before anything is entered on it, or not at all.
    await db.editHistory.clear();
    await repo.setSetting('onboardingChecklist', { welcome: false });
    const [started, { historyId }] = await Promise.all([startFrom(half), enter()]);
    expect(started ?? 0).toBeLessThan(historyId ?? 0);
  });

  it('stays theirs when something is ticked off the list at the same moment', async () => {
    await Promise.all([
      check({ install: true }),
      repo.add('notes', { text: 'Slugs', date: '2027-01-01' }),
      check({ hidden: true }),
    ]);
    expect(await repo.getSetting('onboardingChecklist')).toEqual({
      welcome: true,
      install: true,
      hidden: true,
    });
  });

  it('is kept when it is from before there was a welcome', async () => {
    await repo.setSetting('onboardingChecklist', {});
    await staysAsItIs();
  });

  it('is kept when it was set up in another tab, and says so', async () => {
    openWelcome();
    const button = await screen.findByRole('button', { name: /^An empty plot/ });
    await repo.setSetting('onboardingChecklist', { welcome: true });
    const before = await everything();
    fireEvent.click(button);
    expect(await screen.findByText('The plot')).toBeTruthy();
    await waitFor(() => expect(showToast).toHaveBeenCalledTimes(1));
    expect(showToast.mock.calls[0]?.[0]).toMatchObject({ title: 'Nothing was changed' });
    expect(await everything()).toEqual(before);
  });
});

describe('the way onto the home screen', () => {
  const inSafari = () => {
    const system = 'iPhone; CPU iPhone OS 18_7 like Mac OS X';
    const kit = 'AppleWebKit/605.1.15 (KHTML, like Gecko)';
    pretend({
      userAgent: `Mozilla/5.0 (${system}) ${kit} Version/26.0 Mobile/15E148 Safari/604.1`,
      maxTouchPoints: 5,
    });
  };

  it('has whoever entered something in Safari make a backup before that', () => {
    inSafari();
    show(<InstallHelp hasRecords />);
    const backup = screen.getByRole('button', { name: 'Make a backup' });
    const steps = screen.getByRole('list', { name: 'Steps' });
    expect(backup.compareDocumentPosition(steps)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByText(/The app on your home screen won’t have these records/)).toBeTruthy();
    cleanup();
    show(<InstallHelp hasRecords={false} />);
    expect(screen.queryByRole('button', { name: 'Make a backup' })).toBeNull();
  });

  it('says nothing of a backup when the share sheet was closed', async () => {
    inSafari();
    const share = vi.fn().mockRejectedValue(new DOMException('Share canceled', 'AbortError'));
    pretend({ share, canShare: () => true });
    show(<InstallHelp hasRecords />);
    fireEvent.click(screen.getByRole('button', { name: 'Make a backup' }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(showToast).not.toHaveBeenCalled();
  });

  it('is found by the app that was opened from there', async () => {
    inSafari();
    expect(isInstalled()).toBe(false);
    pretend({ standalone: true }); // on an iPhone
    expect(isInstalled()).toBe(true);
    show(<InstallHelp hasRecords />);
    expect(screen.getByText(/It is on your home screen/)).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Steps' })).toBeNull();
    cleanup();
    // It is not asked for there, neither in the welcome nor on Today.
    render(
      <MemoryRouter initialEntries={['/welcome']}>
        <Routes>
          <Route path="/welcome" element={<WelcomeScreen />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Where is your plot?' })).toBeTruthy();
    cleanup();
    show(<SetupCard />);
    expect(await screen.findByText('Set up')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Show \d more$/ }));
    expect(screen.queryByText('Put it on your home screen')).toBeNull();

    pretend({ standalone: false });
    const isStandalone = (query: string) =>
      ({ matches: query === '(display-mode: standalone)' }) as MediaQueryList;
    vi.spyOn(window, 'matchMedia').mockImplementation(isStandalone);
    expect(isInstalled()).toBe(true);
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

  const openSoils = () =>
    render(
      <MemoryRouter initialEntries={['/plan', '/today', '/soil']}>
        <Routes>
          <Route path="/plan" element={<p>The plan</p>} />
          <Route path="/today" element={<SetupSection />} />
          <Route path="/soil" element={<SoilScreen />} />
        </Routes>
      </MemoryRouter>,
    );
  const asksForIt = () => screen.queryByText('Say what your soil is like') !== null;

  it('is no longer asked for once it was said, and is again after an Undo', async () => {
    openSoils();
    fireEvent.click(await screen.findByRole('button', { name: /^Clay Heavy/ }));
    expect(await screen.findByText('Make a first backup')).toBeTruthy();
    expect(asksForIt()).toBe(false);
    const [said] = showToast.mock.calls[0] as [{ action: { run: () => void } }];
    said.action.run();
    await waitFor(() => expect(asksForIt()).toBe(true));
  });

  it('counts as said when it is the one that every plot starts with', async () => {
    openSoils();
    fireEvent.click(await screen.findByRole('button', { name: /^Loam/ }));
    expect(await screen.findByText('Make a first backup')).toBeTruthy();
    expect(asksForIt()).toBe(false);
  });

  it('goes back one page, however often it is tapped', async () => {
    openSoils();
    const clay = await screen.findByRole('button', { name: /^Clay Heavy/ });
    fireEvent.click(clay);
    fireEvent.click(clay);
    expect(await screen.findByText('Make a first backup')).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText('The plan')).toBeNull();
    expect(await db.editHistory.count()).toBe(1);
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

  it('can be put away as well when one thing is left', async () => {
    await repo.setSetting('onboardingChecklist', { soil: true, install: true });
    await repo.add('growItems', { plotId, cropId: 'leek', seasonYear: 2027 });
    show(<SetupCard />);
    expect(await screen.findByText('1 thing to do')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Show/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Put this list away' }));
    await waitFor(() => expect(screen.queryByText('Set up')).toBeNull());
  });
});

describe('the reminder of a backup', () => {
  it('comes after a week, and again a week after "Later"', async () => {
    const DAY = 86_400_000;
    const start = Date.now();
    await repo.add('notes', { text: 'Slugs', date: '2027-01-01' });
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

  it('goes once one was shared, but not when the share sheet was closed', async () => {
    await repo.add('notes', { text: 'Slugs', date: '2027-01-01' });
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 8 * 86_400_000 });
    const share = vi.fn().mockRejectedValueOnce(new DOMException('Share canceled', 'AbortError'));
    pretend({ share, canShare: () => true });
    show(<BackupCard />);
    const button = await screen.findByRole('button', { name: 'Share a backup' });
    fireEvent.click(button);
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false));
    expect(showToast).not.toHaveBeenCalled();
    expect(await repo.getSetting('lastBackupAt')).toBeNull();

    fireEvent.click(button);
    await waitFor(() => expect(screen.queryByText('Time for a backup')).toBeNull());
    expect(showToast).toHaveBeenCalledWith({ title: 'Backup shared' });
  });
});
