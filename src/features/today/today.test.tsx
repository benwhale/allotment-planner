import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import { weatherService } from '@/services/weather';
import { aBed, aPlot } from '@/test/db';
import { archiveReply, forecastReply, type MadeUpDay } from '@/test/weather';
import { Toaster } from '@/ui/Toast';
import { TodayScreen } from './TodayScreen';

/** Opens the app on a day. No rain for months, apart from what `dayOf` says. 0 is that day. */
function comeOn(today: string, dayOf?: (day: number) => Partial<MadeUpDay>) {
  vi.setSystemTime(Date.parse(`${today}T09:30Z`));
  vi.stubGlobal('fetch', async (url: string) => {
    const reply = url.includes('archive')
      ? archiveReply(url)
      : forecastReply(url, { today, summer: true }, dayOf);
    return new Response(JSON.stringify(reply));
  });
}

/** Beds with chard that has stood there since April, by name. */
async function chardIn(...names: string[]) {
  const location = { lat: 1.23, lon: 2.34, timezone: 'Europe/London' };
  const { result: plot } = await repo.add('plots', aPlot({ location }));
  const ids = new Map<string, string>();
  for (const name of names) {
    const { result: bed } = await repo.add('beds', aBed(plot.id, { name }));
    await repo.add('plantings', {
      plotId: plot.id,
      bedId: bed.id,
      cropId: 'chard',
      methodId: 'plants',
      seasonYear: 2026,
      layout: 'rows',
      seed: 1,
      plan: {},
      actual: { plantOut: '2026-04-20' },
    });
    ids.set(name, bed.id);
  }
  return ids;
}

const waterings = async () =>
  (await db.wateringEvents.toArray()).filter((row) => row.deletedAt === null);

function open() {
  render(
    <MemoryRouter>
      <TodayScreen />
      <Toaster />
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
});
afterEach(() => {
  // First, so that nothing on the screen still asks for the weather while it goes.
  cleanup();
  weatherService.setLocation(null);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('watering from Today', () => {
  it('takes back one bed of a round, and leaves the others watered', async () => {
    comeOn('2026-06-18');
    const beds = await chardIn('Bed 1', 'Bed 2', 'Bed 3');
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Water all 3' }));
    await screen.findByText('Watered 3 beds');
    expect(await waterings()).toHaveLength(3);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Watered: Bed 2' }));
    await screen.findByText('Not watered: Bed 2');
    const left = (await waterings()).map((row) => row.bedId);
    expect(new Set(left)).toEqual(new Set([beds.get('Bed 1'), beds.get('Bed 3')]));
  });

  it('says once what is the same for several beds, and does not count those that can wait', async () => {
    // Twenty dry days after a good soaking, and rain on its way.
    comeOn('2026-06-18', (day) => {
      if (day === -20) return { rainMm: 60 };
      return day === 1 ? { rainMm: 25, rainProb: 90, code: 63 } : {};
    });
    await chardIn('Bed 1', 'Bed 2');
    open();
    await screen.findByRole('heading', { name: 'No need to water' });
    const waiting = screen.getByRole('list', { name: 'Beds that can wait for rain' });
    await waitFor(() =>
      expect(waiting.textContent).toBe(
        'Beds 1 and 2Hold off: about 25 mm of rain is expected tomorrow (90% likely).',
      ),
    );
    expect(screen.queryByText(/needs? water/)).toBeNull();
  });
});

describe('a job on Today', () => {
  it('has a box to tick only when there is something to do', async () => {
    // Seeds have to wait while the ground is this cold.
    comeOn('2026-04-14');
    const beds = await chardIn('Bed 1');
    const [plot] = await db.plots.toArray();
    await repo.add('plantings', {
      plotId: plot?.id ?? '',
      bedId: beds.get('Bed 1') ?? null,
      cropId: 'climbing-french-bean',
      methodId: 'direct-sow',
      seasonYear: 2026,
      layout: 'rows',
      seed: 1,
      plan: { sowDirect: { from: '2026-04-10', to: '2026-04-20' } },
      actual: {},
    });
    await repo.add('customTasks', { title: 'Mend the gate' });
    open();
    await screen.findByRole('checkbox', { name: 'Done: Mend the gate' });
    const wait = screen.getByRole('button', { name: /not yet/ });
    expect(within(wait.closest('li') as HTMLElement).queryByRole('checkbox')).toBeNull();

    // Whoever has done it all the same can say so.
    fireEvent.click(wait);
    fireEvent.click(await screen.findByRole('button', { name: 'I did it anyway' }));
    await waitFor(async () => {
      const sown = (await db.plantings.toArray()).map((row) => row.actual.sowDirect);
      expect(sown).toContain('2026-04-14');
    });
  });
});
