import {
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import type { Bed, Planting } from '@/domain/types';
import { weatherService } from '@/services/weather';
import { aBed, aPlot } from '@/test/db';
import { archiveReply, forecastReply, type MadeUpDay } from '@/test/weather';
import { Toaster } from '@/ui/Toast';
import { TodayScreen } from './TodayScreen';

// Every step reads and writes the whole plot, which can take a while on a busy machine.
configure({ asyncUtilTimeout: 3000 });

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

/**
 * Presses something as soon as it can be pressed. To find it first and press it then would now and
 * then press what has just been drawn anew elsewhere, which does nothing.
 */
const pressOn = (find: () => HTMLElement, times = 1) =>
  waitFor(() => {
    const target = find() as HTMLButtonElement;
    expect(target.disabled).toBe(false);
    for (let n = 0; n < times; n++) fireEvent.click(target);
  });
const press = (name: string | RegExp) => pressOn(() => screen.getByRole('button', { name }));
/** As with a wet thumb. */
const pressTwice = (name: string) => pressOn(() => screen.getByRole('button', { name }), 2);
const tick = (name: string) => pressOn(() => screen.getByRole('checkbox', { name }));
const write = async (label: string, value: string) =>
  fireEvent.change(await screen.findByLabelText(label), { target: { value } });
/** The row on which something is said, with all that stands on it. */
const rowOf = async (name: RegExp) =>
  (await screen.findByRole('button', { name })).closest('li') as HTMLElement;
const boxIn = (row: HTMLElement) => within(row).queryByRole('checkbox');

/** Pulls a row aside with a finger, by so many pixels. */
function pull(row: HTMLElement, by: number) {
  const on = within(row).getAllByRole('button').at(-1) as HTMLElement;
  const at = (x: number) => ({
    clientX: 400 + x,
    clientY: 200,
    pointerType: 'touch',
    isPrimary: true,
  });
  fireEvent.pointerDown(on, at(0));
  for (const part of [0.1, 0.5, 1]) fireEvent.pointerMove(on, at(by * part));
  fireEvent.pointerUp(on, at(by));
}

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
    await press('Water all 3');
    await screen.findByText('Watered 3 beds');
    expect(await waterings()).toHaveLength(3);

    await tick('Watered: Bed 2');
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

  it('takes the last amount that was tapped, also when it is still being saved', async () => {
    comeOn('2026-06-18');
    await chardIn('Bed 1');
    await open();
    await press('Water it');
    await press('Change amount');
    // A soak has to be worked out first, and so is slower than cans.
    for (const amount of ['Light', 'Good soak', '2']) {
      fireEvent.click(screen.getByRole('radio', { name: amount }));
    }
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await screen.findByText('2 cans, 20 litres');
    expect(await waterings()).toMatchObject([{ kind: 'cans', litres: 20 }]);
    await press('Undo');
    await waitFor(async () => expect(await waterings()).toEqual([]));
  });

  it('can still be undone when its amount was looked at and left as it was', async () => {
    comeOn('2026-06-18');
    await chardIn('Bed 1');
    await open();
    await press('Water it');
    await press('Change amount');
    await waitFor(() => expect(screen.queryByText('Watered Bed 1')).toBeNull());
    await press('Close');
    await screen.findByText('Watered Bed 1');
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
    expect(boxIn(await rowOf(/not yet/))).toBeNull();

    // Whoever has done it all the same can say so.
    await press(/not yet/);
    await press('I did it anyway');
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
    await pressTwice('Tomorrow');
    await screen.findByText('Put off until tomorrow: strim the path');
    expect(await db.taskStates.toArray()).toMatchObject([{ until: '2026-06-19' }]);
    await press(/^Strim the path/);
    await pressTwice('Done');
    await screen.findByText('Done: strim the path');
    expect(await db.customTasks.toArray()).toMatchObject([{ due: '2026-06-25' }]);
  });

  it('says where it is when there is another like it', async () => {
    comeOn('2026-05-26');
    const bed = await aBedOfOurs();
    const sown = { methodId: 'direct-sow' } as const;
    await grow(bed, { ...sown, cropId: 'parsnip', actual: { sowDirect: '2026-04-10' } });
    await grow(bed, { ...sown, cropId: 'carrot', actual: { sowDirect: '2026-04-20' } });
    await open();
    await screen.findByRole('checkbox', { name: 'Done: Thin the seedlings, Carrots in Bed 1' });
    await tick('Done: Thin the seedlings, Parsnips in Bed 1');
    const said = await screen.findByText('Done: thin the seedlings');
    expect(said.parentElement?.textContent).toContain('Parsnips in Bed 1');
  });

  it('is pulled aside to the first day that makes a difference', async () => {
    comeOn('2026-06-18');
    await aBedOfOurs();
    await repo.add('customTasks', { title: 'Mend the gate', due: '2026-06-21' });
    await open();
    pull(await rowOf(/^Mend the gate/), -200);
    await screen.findByText('Put off until Thu 25 Jun: mend the gate');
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
    await pressTwice('Not ready yet');
    await screen.findByText('Put off until Wed 22 Jul: pick courgettes');
    expect(await db.taskStates.count()).toBe(1);
    const isReady = () => screen.queryByRole('list', { name: 'Ready to harvest' }) !== null;
    for (const day of ['2026-07-19', '2026-07-20', '2026-07-21']) {
      await comeBackOn(day);
      expect(isReady(), day).toBe(false);
    }
    await comeBackOn('2026-07-22');
    expect(isReady()).toBe(true);
  });

  it('is written down also while it is put off, and cannot be ticked off without', async () => {
    comeOn('2026-07-18');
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
    // To tick it off would silence it for good, with nothing picked.
    const row = await rowOf(/^Pick courgettes.*from about Wed 22 Jul/);
    expect(boxIn(row)).toBeNull();
    pull(row, 200);
    await press(/^Pick courgettes/);
    await press('Log harvest');
    await screen.findByText('Harvest logged: courgettes');
    expect(await db.harvests.count()).toBe(2);
    expect(await db.taskStates.toArray()).toMatchObject([{ state: 'snoozed' }]);
    await comeBackOn('2026-07-21');
    await screen.findByRole('list', { name: 'Ready to harvest' });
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

describe('the nights on Today', () => {
  it('are as cold as they get on the plot, also in the week ahead', async () => {
    comeOn('2026-05-12', () => ({ minC: 5, maxC: 14 }));
    const { plotId } = await aBedOfOurs();
    await repo.update('plots', plotId, { frost: { microclimate: 'frost-pocket' } });
    await open();
    await screen.findByText(/Down to about 3 °C tonight\./);
    await press(/up to 14 °C/);
    const [tomorrow] = within(screen.getByRole('list', { name: 'The week ahead' })).getAllByRole(
      'listitem',
    );
    expect(tomorrow?.textContent).toContain('3 to 14 °C');
  });

  it('are warned of until that is dealt with, once, and again after Undo', async () => {
    comeOn('2026-05-12', (day) => ({ minC: day === 1 ? -1 : 6 }));
    await grow(await aBedOfOurs(), {
      cropId: 'courgette',
      methodId: 'plants',
      actual: { plantOut: '2026-05-08' },
    });
    await repo.add('customTasks', { title: 'Mend the gate' });
    await open();
    // A tick holds the day as it is for a moment, so the warning stands there after it is saved.
    await tick('Done: Mend the gate');
    await press('They’re covered');
    await screen.findByText('Frost tonight: dealt with');
    const button = screen.getByRole('button', { name: 'They’re covered' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await press('Undo');
    await waitFor(async () => {
      const rows = (await db.taskStates.toArray()).filter((row) => row.deletedAt === null);
      expect(rows).toEqual([]);
    });
    // In its place there is a button that works.
    await press('They’re covered');
    await screen.findByText('Frost tonight: dealt with');
    await waitFor(() => expect(screen.queryByText('Frost tonight')).toBeNull());
  });
});
