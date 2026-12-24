import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import type { Bed, Planting } from '@/domain/types';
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

/** Writes down that something grows in a bed. */
async function grow(
  bed: Bed,
  {
    cropId,
    methodId,
    ...dates
  }: Pick<Planting, 'cropId' | 'methodId' | 'actual'> & Partial<Pick<Planting, 'plan'>>,
) {
  const { result } = await repo.add('plantings', {
    plotId: bed.plotId,
    bedId: bed.id,
    cropId,
    methodId,
    seasonYear: 2026,
    layout: 'rows',
    seed: 1,
    plan: {},
    ...dates,
  });
  return result;
}

/** A plot with a bed. */
async function aBedOfOurs(name = 'Bed 1') {
  const location = { lat: 1.23, lon: 2.34, timezone: 'Europe/London' };
  const [known] = await db.plots.toArray();
  const plot = known ?? (await repo.add('plots', aPlot({ location }))).result;
  return (await repo.add('beds', aBed(plot.id, { name }))).result;
}

/** Beds with chard that has stood there since April, by name. */
async function chardIn(...names: string[]) {
  const ids = new Map<string, string>();
  for (const name of names) {
    const bed = await aBedOfOurs(name);
    await grow(bed, { cropId: 'chard', methodId: 'plants', actual: { plantOut: '2026-04-20' } });
    ids.set(name, bed.id);
  }
  return ids;
}

const waterings = async () =>
  (await db.wateringEvents.toArray()).filter((row) => row.deletedAt === null);

const press = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole('button', { name }));
const write = async (label: string, value: string) =>
  fireEvent.change(await screen.findByLabelText(label), { target: { value } });
/** As with a wet thumb. */
const pressTwice = async (name: string) => {
  const button = await screen.findByRole('button', { name });
  fireEvent.click(button);
  fireEvent.click(button);
};

/** Opens the app, and waits until the day is worked out with its weather. */
async function open() {
  render(
    <MemoryRouter>
      <TodayScreen />
      <Toaster />
    </MemoryRouter>,
  );
  await screen.findByRole('list', { name: 'Weather' });
}

/** Leaves the app, and opens it again on another day. */
async function comeBackOn(day: string) {
  leave();
  comeOn(day);
  await open();
}

function leave() {
  // First, so that nothing on the screen still asks for the weather while it goes.
  cleanup();
  weatherService.setLocation(null);
}

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
});
afterEach(() => {
  leave();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('watering from Today', () => {
  it('takes back one bed of a round, and leaves the others watered', async () => {
    comeOn('2026-06-18');
    const beds = await chardIn('Bed 1', 'Bed 2', 'Bed 3');
    await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Water all 3' }));
    await screen.findByText('Watered 3 beds');
    expect(await waterings()).toHaveLength(3);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Watered: Bed 2' }));
    await screen.findByText('Not watered: Bed 2');
    const left = (await waterings()).map((row) => row.bedId);
    expect(new Set(left)).toEqual(new Set([beds.get('Bed 1'), beds.get('Bed 3')]));
  });

  it('can still be undone once its amount was changed', async () => {
    comeOn('2026-06-18');
    await chardIn('Bed 1', 'Bed 2');
    await open();
    await press('Water all 2');
    await press('Change amount');
    for (const amount of ['Light', 'Good soak', 'Light']) {
      fireEvent.click(screen.getByRole('radio', { name: amount }));
      const kind = amount === 'Light' ? 'light' : 'soak';
      await waitFor(async () =>
        expect((await waterings()).map((event) => event.kind)).toEqual([kind, kind]),
      );
    }
    await press('Close');
    await screen.findByText(/^About \d+ litres in all$/);
    await press('Undo');
    await waitFor(async () => expect(await waterings()).toEqual([]));
  });

  it('says once what is the same for several beds, and does not count those that can wait', async () => {
    // Twenty dry days after a good soaking, and rain on its way.
    comeOn('2026-06-18', (day) => {
      if (day === -20) return { rainMm: 60 };
      return day === 1 ? { rainMm: 25, rainProb: 90, code: 63 } : {};
    });
    await chardIn('Bed 1', 'Bed 2');
    await open();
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
    await grow(await aBedOfOurs(), {
      cropId: 'climbing-french-bean',
      methodId: 'direct-sow',
      plan: { sowDirect: { from: '2026-04-10', to: '2026-04-20' } },
      actual: {},
    });
    await repo.add('customTasks', { title: 'Mend the gate' });
    await open();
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

  it('is written down once, however quickly its button is pressed again', async () => {
    comeOn('2026-06-18');
    await aBedOfOurs();
    await repo.add('customTasks', { title: 'Strim the path', due: '2026-06-18', repeat: 'weekly' });
    await open();
    await press(/^Strim the path/);
    await pressTwice('Done');
    await screen.findByText('Done: strim the path');
    expect(await db.customTasks.toArray()).toMatchObject([{ due: '2026-06-25' }]);
  });

  it('of one’s own can be looked up before its time comes', async () => {
    comeOn('2026-12-24');
    await aBedOfOurs();
    await open();
    await press('Add a job');
    await write('What is to be done', 'Order seed potatoes');
    await write('By when', '2027-01-20');
    await pressTwice('Save');
    await screen.findByText('Added: Order seed potatoes');
    screen.getByText('Under “Show more” until Wed 13 Jan.');
    expect(await db.customTasks.toArray()).toHaveLength(1);

    expect(screen.queryByRole('list', { name: 'Later' })).toBeNull();
    await press('Show 1 more job');
    expect(screen.getByRole('list', { name: 'Later' }).textContent).toContain('By Wed 20 Jan.');
    // It can be changed or deleted. There is no sense in putting it off to a day before that.
    await press(/^Order seed potatoes/);
    await screen.findByRole('button', { name: 'Change it' });
    expect(screen.queryByText('Or show it again')).toBeNull();
  });
});

describe('a harvest on Today', () => {
  it('is asked about again four days after “Not ready yet”, and not before', async () => {
    comeOn('2026-07-18');
    // They are picked every three days, so one round comes due while they are put off.
    const { id } = await grow(await aBedOfOurs(), {
      cropId: 'courgette',
      methodId: 'plants',
      actual: { plantOut: '2026-06-02', firstHarvest: '2026-07-13' },
    });
    const quantity = { kind: 'rough', size: 'bowl' } as const;
    await repo.add('harvests', { plantingId: id, date: '2026-07-13', quantity });
    await open();
    await press(/^Pick courgettes/);
    await press('Not ready yet');
    await screen.findByText('Put off until Wed 22 Jul: pick courgettes');
    const isReady = () => screen.queryByRole('list', { name: 'Ready to harvest' }) !== null;
    for (const day of ['2026-07-19', '2026-07-20', '2026-07-21']) {
      await comeBackOn(day);
      expect(isReady(), day).toBe(false);
    }
    await comeBackOn('2026-07-22');
    expect(isReady()).toBe(true);
  });

  it('can be the last of the season, on a day before, and leaves a perennial in the ground', async () => {
    comeOn('2027-03-02');
    const { id } = await grow(await aBedOfOurs(), {
      cropId: 'jerusalem-artichoke',
      methodId: 'tubers',
      actual: { plantOut: '2026-03-10' },
    });
    await open();
    await press(/^Lift Jerusalem artichokes/);
    await screen.findByText('There is no more until next year.');
    fireEvent.click(screen.getByText('That was the last of it'));
    await press('It was on another day');
    await write('Picked on', '2027-02-27');
    await pressTwice('Log harvest');
    await screen.findByText('Harvest logged: Jerusalem artichokes');
    expect(await db.harvests.toArray()).toMatchObject([{ date: '2027-02-27', final: true }]);
    expect((await db.plantings.get(id))?.actual).toEqual({
      plantOut: '2026-03-10',
      lastHarvest: '2027-02-27',
    });
    // It is there again when the next season starts.
    await comeBackOn('2027-12-20');
    await screen.findByRole('button', { name: /^Lift Jerusalem artichokes/ });
  });
});
