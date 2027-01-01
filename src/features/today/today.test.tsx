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
import { builtInCatalogue } from '@/data/crops';
import { db, repo } from '@/db';
import type { Bed, Crop, Harvest, Planting, Task } from '@/domain/types';
import { weatherService } from '@/services/weather';
import { aBed, aPlot } from '@/test/db';
import { archiveReply, forecastReply, type MadeUpDay } from '@/test/weather';
import { Toaster } from '@/ui/Toast';
import { MonthSection } from './MonthSection';
import { LaterScreen, TodayScreen } from './TodayScreen';
import { canComeToNothing, leaveOut } from './writes';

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
async function aBedOfOurs(name = 'Bed 1', over: Partial<Bed> = {}) {
  const location = { lat: 1.23, lon: 2.34, timezone: 'Europe/London' };
  const [known] = await db.plots.toArray();
  const plot = known ?? (await repo.add('plots', aPlot({ location }))).result;
  return (await repo.add('beds', aBed(plot.id, { name, ...over }))).result;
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

/** Opens the page of what has no day. */
async function openLater() {
  render(
    <MemoryRouter>
      <LaterScreen />
      <Toaster />
    </MemoryRouter>,
  );
  await waitFor(() => expect(screen.queryByText('Working out the day')).toBeNull());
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
  localStorage.clear();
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

  describe('when it is more than one round', () => {
    /** Courgettes that have just been planted, among beds of chard, after a dry spring. */
    async function aDrySpell() {
      comeOn('2026-06-18');
      const bed = await aBedOfOurs('Bed 4');
      await grow(bed, {
        cropId: 'courgette',
        methodId: 'plants',
        actual: { plantOut: '2026-06-15' },
      });
      await chardIn('Bed 1', 'Bed 2', 'Bed 3');
      await open();
    }
    const card = async () =>
      (await screen.findByRole('heading', { name: 'Needs water' })).closest(
        'section',
      ) as HTMLElement;
    const rows = () =>
      within(screen.getByRole('list', { name: 'Beds to water' }))
        .getAllByRole('checkbox')
        .map((box) => box.getAttribute('aria-label')?.replace('Watered: ', ''));
    const MORE_CANS = 'Carry more or fewer cans';
    /** The strip shows it at once, before anything has been looked up. */
    const choose = (cans: string) => {
      const more = screen.queryByRole('button', { name: MORE_CANS });
      if (more) fireEvent.click(more);
      const choice = screen.getByRole('radio', { name: cans });
      fireEvent.click(choice);
      expect(choice).toHaveProperty('checked', true);
    };

    /** Everything stays as it was for two seconds after a tick. */
    const later = { timeout: 5000 };

    it('opens with what matters most, and says how much there is after that', async () => {
      await aDrySpell();
      const { textContent } = await card();
      expect(textContent).toMatch(/\d\d cans in all, about \d\d\d litres\. The 3 that matter most/);
      expect(rows()).toEqual(['Bed 4']);
      expect(textContent).toContain('Courgettes, newly planted.');
      expect(textContent).toContain('Water close to the plants, not all over the bed.');
      await press(MORE_CANS);
      expect((await card()).textContent).toContain('Next in line: Bed 1, Bed 2 and Bed 3.');
      await press('Water it');
      const done = /^What matters most has had its water\. The rest would take/;
      await screen.findByText(done, undefined, later);
      expect(rows()).toEqual(['Bed 1', 'Bed 2', 'Bed 3']);
      // The chard is big enough to water all of its ground.
      expect(screen.queryByText(/^Water close to the plants/)).toBeNull();
    });

    it('asks how much of one big bed somebody can do', async () => {
      comeOn('2026-06-18');
      const shape = { type: 'rect', x: 0, y: 0, w: 600, h: 120 } as const;
      const lettuces = await aBedOfOurs('Salad bed', { shape });
      await grow(lettuces, {
        cropId: 'lettuce-hearting',
        methodId: 'plants',
        actual: { plantOut: '2026-04-20' },
      });
      await open();
      // Nothing here can wait, so it opens with all of it.
      expect((await card()).textContent).toMatch(/^Needs waterWater it20 cans in all, about/);
      await press(MORE_CANS);
      expect(screen.getByRole('radio', { name: 'All' })).toHaveProperty('checked', true);
      choose('5');
      await screen.findByText(/A good soak would take 20 cans\.$/);
      await press('Water it');
      expect(await screen.findByText('5 cans, 50 litres')).toBeDefined();
      // That will do them for today.
      await waitFor(() => expect(screen.queryByText('Needs water')).toBeNull(), later);
    });

    it('goes as far as somebody can carry, and then says that this was it', async () => {
      await aDrySpell();
      await card();
      choose('20');
      await waitFor(() => expect(rows()).toEqual(['Bed 4', 'Bed 1', 'Bed 2']));
      expect((await card()).textContent).toContain('Bed 4: water close to the plants, not all');
      await press('Water these 3');
      await screen.findByText('Watered 3 beds');
      const poured = await waterings();
      expect(poured.map(({ kind }) => kind)).toEqual(['soak', 'soak', 'cans']);
      const last = await screen.findByText(/^That was your 20 cans\. Next in line:/, undefined, {
        timeout: 5000,
      });
      // Bed 2 only had a part of its soak, but that will do for now.
      expect(last.textContent).toBe('That was your 20 cans. Next in line: Bed 3.');
      // Another round of as many, after a rest.
      choose('20');
      await waitFor(() => expect(rows()).toEqual(['Bed 3']));
      // The first round was a mistake after all. There are still 20 cans to go round.
      await press('Undo');
      await waitFor(() => expect(rows()).toEqual(['Bed 4', 'Bed 1', 'Bed 2']));
      expect((await card()).textContent).not.toContain('of your 20 cans');
    });

    it('counts the cans from when somebody said how many', async () => {
      await aDrySpell();
      await tick('Watered: Bed 4');
      await screen.findByText('Watered Bed 4');
      // The row of Bed 4 still stands there with its tick, but its cans were not among these ten.
      choose('10');
      await waitFor(() => expect(rows()).toEqual(['Bed 1']), later);
      const { textContent } = await card();
      expect(textContent).toContain('10 cans');
      expect(textContent).not.toContain('of your 10 cans');
    });

    it('says how many are left of them, and does not take cans for minutes', async () => {
      await aDrySpell();
      await card();
      choose('10');
      await waitFor(() => expect(rows()).toEqual(['Bed 4', 'Bed 1']));
      await tick('Watered: Bed 4');
      await screen.findByText('7 of your 10 cans are left.', undefined, later);
      const [plot] = await db.plots.toArray();
      const defaults = { ...aPlot().defaults, wateringMethod: 'hose' } as const;
      await repo.update('plots', plot?.id ?? '', { defaults });
      await screen.findByText('How many minutes do you have?');
      expect(screen.queryByText(/^\d of your/)).toBeNull();
      expect(screen.getByRole('radio', { name: 'All' })).toHaveProperty('checked', true);
    });

    it('remembers it until the day is over', async () => {
      await aDrySpell();
      await card();
      choose('All');
      await waitFor(() => expect(rows()).toEqual(['Bed 4', 'Bed 1', 'Bed 2', 'Bed 3']));
      await comeBackOn('2026-06-18');
      await screen.findByRole('button', { name: 'Water all 4' });
      await comeBackOn('2026-06-19');
      await screen.findByRole('button', { name: 'Water it' });
    });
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
    expect(boxIn(await rowOf(/Not yet\./))).toBeNull();

    // Whoever has done it all the same can say so.
    await press(/Not yet\./);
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

    expect(screen.queryByRole('list', { name: 'Jobs: Elsewhere' })).toBeNull();
    await press('Show 1 more job');
    expect(screen.getByRole('list', { name: 'Jobs: Elsewhere' }).textContent).toContain(
      'By Wed 20 Jan.',
    );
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
    const row = await rowOf(/^Pick courgettes.*From about Wed 22 Jul/);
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

  it('was not picked before the crop went in, though it can be earlier than the first pick', async () => {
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
    await press('It was on another day');
    await write('Picked on', '2026-05-20');
    await screen.findByText(/^That is before it was planted/);
    const log = screen.getByRole('button', { name: 'Log harvest' }) as HTMLButtonElement;
    expect(log.disabled).toBe(true);
    await write('Picked on', '2026-07-10');
    await press('Log harvest');
    await screen.findByText('Harvest logged: courgettes');
    expect((await db.harvests.toArray()).map(({ date }) => date).sort()).toEqual([
      '2026-07-10',
      '2026-07-13',
    ]);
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

describe('a frost further ahead', () => {
  const visit = async (day: string, frostOn?: string) => {
    leave();
    const cold = (n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString();
    comeOn(day, (n) => ({ minC: cold(n).startsWith(frostOn ?? 'never') ? -1 : 6 }));
    await open();
  };

  /** Whoever reads the page is there for longer than it takes to remember what it showed. */
  const remembered = (night: string) =>
    waitFor(async () =>
      expect((await repo.getSetting('frostSeen'))?.nights.map(({ date }) => date)).toEqual([night]),
    );

  it('is only possible, and Today says when the forecast has moved it or taken it back', async () => {
    comeOn('2026-05-12');
    await grow(await aBedOfOurs(), {
      cropId: 'courgette',
      methodId: 'plants',
      actual: { plantOut: '2026-05-08' },
    });
    await visit('2026-05-12', '2026-05-17');
    await screen.findByText('Frost possible on the night of Sat 16 May');
    expect(screen.queryByText(/The forecast has changed/)).toBeNull();
    await remembered('2026-05-17');

    await visit('2026-05-13', '2026-05-18');
    await screen.findByText('Frost possible on the night of Sun 17 May');
    await screen.findByText(
      /The forecast has changed: the night of Sat 16 May now looks milder, at about 6 °C\.$/,
    );
    await remembered('2026-05-18');

    await visit('2026-05-14');
    await screen.findByText('Frost less likely on the night of Sun 17 May');
    await press('Got it');
    await waitFor(() =>
      expect(screen.queryByText('Frost less likely on the night of Sun 17 May')).toBeNull(),
    );
    const seen = await repo.getSetting('frostSeen');
    expect(seen).toMatchObject({ nights: [], shift: { date: '2026-05-18', on: '2026-05-14' } });
  });
});

describe('a frost that was dealt with', () => {
  it('is announced again when it has gone and come back', async () => {
    const saturday = (day: string) => (n: number) =>
      new Date(Date.parse(day) + n * 86_400_000).toISOString().startsWith('2026-05-17');
    const visit = async (day: string, minC: number) => {
      leave();
      const isIt = saturday(day);
      comeOn(day, (n) => ({ minC: isIt(n) ? minC : 6 }));
      await open();
    };
    const taps = async () =>
      (await db.taskStates.toArray()).filter((row) => row.deletedAt === null).length;
    await grow(await aBedOfOurs(), {
      cropId: 'courgette',
      methodId: 'plants',
      actual: { plantOut: '2026-05-08' },
    });
    await visit('2026-05-12', -1);
    await press('Got it');
    await waitFor(() =>
      expect(screen.queryByText('Frost possible on the night of Sat 16 May')).toBeNull(),
    );
    expect(await taps()).toBe(1);

    await visit('2026-05-13', 6);
    await screen.findByText('Frost less likely on the night of Sat 16 May');
    await waitFor(async () => expect(await taps()).toBe(0));

    await visit('2026-05-14', -3);
    await screen.findByText('Frost on the night of Sat 16 May');
  });
});

describe('the jobs of the month', () => {
  /** The titles in the block, or null when there is no block. */
  const inMonth = () => {
    const list = screen.queryByRole('list', { name: 'This month' });
    const boxes = list && within(list).queryAllByRole('checkbox');
    return boxes?.map((box) => box.getAttribute('aria-label')?.replace('Done: ', '')) ?? null;
  };
  const decisions = async () =>
    (await db.taskStates.toArray())
      .filter((row) => row.deletedAt === null)
      .map(({ taskKey, state, until, doneAt }) => ({ taskKey, state, until, doneAt }));

  const flip = async (name: string) => fireEvent.click(await screen.findByRole('switch', { name }));

  const comeBackLater = async (day: string) => {
    leave();
    comeOn(day);
    await openLater();
  };

  /** Opens the part of Settings that is about them. */
  function openSettings() {
    leave();
    render(
      <MemoryRouter>
        <MonthSection />
        <Toaster />
      </MemoryRouter>,
    );
  }

  it('are four at the most, ticked off like any other job', async () => {
    comeOn('2027-11-20');
    await aBedOfOurs();
    await openLater();
    const compost = 'Get in compost for the beds';
    const leaves = 'Collect leaves for leaf mould';
    const seed = 'Order seed for the year ahead';
    // The app has only just come, so it cannot know what is in store.
    const stores = 'Check the crops in store';
    expect(inMonth()).toEqual([compost, stores, leaves, seed]);
    expect((await rowOf(/^Get in compost/)).textContent).toContain(
      'A no-dig bed gets 2.5 to 5 cm on top each year. At 2.5 cm, 1 bed takes about 90 litres, or 2 bags of 50.',
    );

    await tick(`Done: ${leaves}`);
    await screen.findByText('Done: collect leaves for leaf mould');
    expect(await decisions()).toEqual([
      { taskKey: 'month:make-leaf-mould', state: 'done', until: undefined, doneAt: '2027-11-20' },
    ]);
    await waitFor(() => expect(inMonth()).toEqual([compost, stores, seed]));
    screen.getByText('1 done');
    await press('Undo');
    await waitFor(() => expect(inMonth()).toEqual([compost, stores, leaves, seed]));

    // Not late in December, but gone.
    await comeBackLater('2027-12-16');
    expect(inMonth()).toEqual([stores, seed, 'Clean and sharpen the tools']);
  });

  it('leave the rest for another time once four are done', async () => {
    comeOn('2027-11-20');
    const { plotId } = await aBedOfOurs();
    const place = { plotId, z: 1, shape: { type: 'rect', x: 0, y: 0, w: 60, h: 60 } } as const;
    for (const kind of ['greenhouse', 'waterbutt'] as const) {
      await repo.add('structures', { ...place, kind, name: `Our ${kind}` });
    }
    await openLater();
    await press('Show 3 more for this month');
    expect(inMonth()).toHaveLength(7);
    for (const name of [
      'Clean the greenhouse',
      'Clean out the water butt',
      'Get in compost for the beds',
      'Clean and sharpen the tools',
    ]) {
      await tick(`Done: ${name}`);
    }
    await waitFor(() => expect(inMonth()).toHaveLength(3));
    await press('Show fewer');
    screen.getByText('You have done 4 this month. The rest can wait.');
    screen.getByText('4 done');
    await press('Show 3 more for this month');
    expect(inMonth()).toHaveLength(3);
    // Today still leads to them.
    leave();
    await open();
    await screen.findByText('3 small jobs that can wait.');
  });

  it('say how and why, and can be put off', async () => {
    comeOn('2027-05-20');
    await aBedOfOurs();
    await openLater();
    await press(/^Hoe off the small weeds/);
    const sheet = within(await screen.findByRole('dialog', { name: 'Hoe off the small weeds' }));
    sheet.getByText('Weed by hand close to young plants.');
    sheet.getByText('At least once a month, from mid Mar to late Sep.');
    fireEvent.click(sheet.getByRole('button', { name: 'Where this comes from' }));
    const link = sheet.getByRole('link', { name: 'RHS: no-dig gardening' }) as HTMLAnchorElement;
    expect(link.href).toBe('https://www.rhs.org.uk/soil-composts-mulches/no-dig-gardening');
    fireEvent.click(sheet.getByRole('button', { name: 'Next month' }));
    await screen.findByText('Put off until next month: hoe off the small weeds');
    await waitFor(() => expect(inMonth()).not.toContain('Hoe off the small weeds'));
    await comeBackLater('2027-06-03');
    expect(inMonth()).toContain('Hoe off the small weeds');
  });

  it('are pulled aside like the others: right for done, and left for later', async () => {
    comeOn('2027-05-20');
    await aBedOfOurs();
    await openLater();
    pull(await rowOf(/^Look for slugs/), 200);
    await screen.findByText('Done: look for slugs after dark');
    pull(await rowOf(/^Make a feed/), -200);
    // It can be done until August, so it is not gone for a year.
    await screen.findByText('Put off until next month: make a feed from comfrey or nettles');
    expect(await decisions()).toEqual([
      expect.objectContaining({ taskKey: 'month:look-for-slugs', state: 'done' }),
      expect.objectContaining({ taskKey: 'month:make-feed', until: '2027-06-03' }),
    ]);
  });

  it('can be hidden for good, one or all of them, and brought back in Settings', async () => {
    comeOn('2027-02-15');
    await aBedOfOurs();
    await openLater();
    const all = inMonth();
    expect(all).toHaveLength(4);
    await press(/^Clean and sharpen the tools/);
    await press('Never');
    await screen.findByText('Hidden for good: clean and sharpen the tools');
    await waitFor(() => expect(inMonth()).toHaveLength(3));

    openSettings();
    const row = (await screen.findByText('Clean and sharpen the tools')).closest('li');
    expect(row?.textContent).toContain('Hidden for good.');
    await press('Show again: Clean and sharpen the tools');
    await screen.findByText('Shown again: clean and sharpen the tools');
    await waitFor(() => expect(screen.queryByText('Hidden for good.')).toBeNull());
    await flip('Show them under “No hurry”');
    await waitFor(async () =>
      expect(await decisions()).toEqual([expect.objectContaining({ taskKey: 'month' })]),
    );
    await comeBackLater('2027-02-16');
    expect(inMonth()).toBeNull();

    openSettings();
    await flip('Show them under “No hurry”');
    await waitFor(async () => expect(await decisions()).toEqual([]));
    await comeBackLater('2027-02-17');
    expect(inMonth()).toEqual(all);
  });
});

describe('coming back after a while', () => {
  const plantings = async () => new Map((await db.plantings.toArray()).map((p) => [p.cropId, p]));

  /** Crops of last year, none of which anybody has said anything about since. */
  async function leftAlone(...crops: [string, string][]) {
    const bed = await aBedOfOurs();
    for (const [cropId, sowDirect] of crops) {
      await grow(bed, { cropId, methodId: 'direct-sow', actual: { sowDirect } });
    }
    await open();
  }

  it('asks what became of a crop that should be over, and takes that it came to nothing', async () => {
    comeOn('2026-12-28');
    await leftAlone(['chinese-cabbage', '2026-08-05']);
    fireEvent.click(await screen.findByRole('checkbox', { name: /What became of the Chinese/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'It came to nothing' }));
    const dialog = within(await screen.findByRole('dialog', { name: /^Nothing came of the/ }));
    const button = dialog.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    fireEvent.click(dialog.getByRole('button', { name: 'Dried out' }));
    // Nothing is filled in for a season that is long over.
    expect(button.disabled).toBe(true);
    fireEvent.click(dialog.getByRole('button', { name: 'Can’t remember' }));
    fireEvent.click(button);
    await waitFor(async () =>
      expect((await plantings()).get('chinese-cabbage')).toMatchObject({
        failed: true,
        failedWhy: { cause: 'dry' },
      }),
    );
    const { actual, about } = (await plantings()).get('chinese-cabbage') as Planting;
    const { clear = '' } = actual;
    expect(clear > '2026-10-01' && clear < '2026-12-10').toBe(true);
    expect(about).toEqual({ clear });
    await waitFor(() => expect(screen.queryByText(/What became of/)).toBeNull());
  });

  it('settles all that is overdue in one go, and that can be undone', async () => {
    comeOn('2027-01-10');
    await leftAlone(
      ['chinese-cabbage', '2026-08-05'],
      ['chinese-cabbage', '2026-08-12'],
      ['florence-fennel', '2026-08-08'],
      ['florence-fennel', '2026-08-12'],
      ['endive', '2026-08-15'],
    );
    fireEvent.click(await screen.findByRole('button', { name: /^Catch up on all \d+$/ }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Catch up' }));
    expect((dialog.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    const save = () => dialog.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    const jobs = dialog.getByRole('list', { name: 'Overdue jobs' });
    const endive = within(
      within(jobs)
        .getByRole('heading', { name: /endive/ })
        .closest('li') as HTMLElement,
    );
    fireEvent.click(endive.getAllByRole('radio')[0] as HTMLElement);
    // It is not saved with a day that nobody gave.
    expect(save().disabled).toBe(true);
    fireEvent.click(endive.getByRole('button', { name: 'Can’t remember' }));
    fireEvent.click(save());
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Catch up' })).toBeNull());
    const { actual, about } = (await plantings()).get('endive') as Planting;
    const { lastHarvest = '' } = actual;
    expect(lastHarvest > '2026-10-01' && lastHarvest < '2027-01-01').toBe(true);
    expect(about).toMatchObject({ lastHarvest });
    // What got no answer is as it was.
    expect((await plantings()).get('florence-fennel')?.actual.lastHarvest).toBeUndefined();
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await screen.findByRole('button', { name: /^Catch up on all/ });
    expect((await plantings()).get('endive')?.actual.lastHarvest).toBeUndefined();
  });

  it('keeps a crop that is still there, and asks again after two weeks', async () => {
    comeOn('2026-12-28');
    await leftAlone(['chinese-cabbage', '2026-08-05']);
    fireEvent.click(await screen.findByRole('checkbox', { name: /What became of the Chinese/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Some is still there' }));
    await waitFor(async () =>
      expect((await plantings()).get('chinese-cabbage')?.plan.lastHarvest).toEqual({
        ...{ from: '2027-01-11', to: '2027-01-11' },
      }),
    );
    await waitFor(() => expect(screen.queryByText(/What became of/)).toBeNull());
    expect(await screen.findByText('Ready to harvest')).toBeTruthy();
  });

  describe('that makes way', () => {
    const parsnips = 'What became of the parsnips?';
    const boxOf = (job: string) =>
      screen.getByRole('checkbox', { name: new RegExp(`^Done: ${job}`) });
    const stateOf = async (id: string) => (await db.plantings.get(id))?.actual;
    const due = { from: '2027-03-10', to: '2027-04-10' };
    const beans = { cropId: 'broad-bean', methodId: 'direct-sow', actual: {} } as const;

    /** Parsnips that nobody has said anything about since they were sown. */
    async function stand() {
      comeOn('2027-03-20');
      const bed = await aBedOfOurs();
      const actual = { sowDirect: '2026-04-15' };
      return { bed, old: await grow(bed, { cropId: 'parsnip', methodId: 'direct-sow', actual }) };
    }

    it('is asked after once, though something else goes in there right after', async () => {
      const { bed, old } = await stand();
      await grow(bed, { ...beans, plan: { sowDirect: due } });
      await grow(bed, {
        cropId: 'pea',
        methodId: 'direct-sow',
        actual: {},
        plan: { sowDirect: due },
      });
      await open();
      await pressOn(() => boxOf('Sow broad beans'));
      await screen.findByRole('dialog', { name: parsnips });
      await press('Some is still there');
      await waitFor(() => expect(screen.queryByRole('dialog', { name: parsnips })).toBeNull());
      await pressOn(() => boxOf('Sow peas'));
      await waitFor(async () =>
        expect((await db.plantings.toArray()).filter((p) => p.actual.sowDirect)).toHaveLength(3),
      );
      expect(screen.queryByRole('dialog', { name: parsnips })).toBeNull();
      expect(await stateOf(old.id)).toEqual({ sowDirect: '2026-04-15' });
      expect(await db.taskStates.toArray()).toMatchObject([
        { taskKey: `${old.id}:over`, state: 'snoozed', until: '2027-04-03' },
      ]);
    });

    it('is not asked after when the tick is taken back at once', async () => {
      const { bed } = await stand();
      const sown = await grow(bed, { ...beans, plan: { sowDirect: due } });
      await open();
      await pressOn(() => boxOf('Sow broad beans'), 2);
      const steps = () => db.editHistory.toArray();
      await waitFor(async () => expect((await steps()).at(-1)?.undoneSeq).toBeTruthy());
      expect(await stateOf(sown.id)).toEqual({});
      expect(screen.queryByRole('dialog', { name: parsnips })).toBeNull();
    });

    it('went on the day that is given for the sowing, whatever became of it', async () => {
      const { bed, old } = await stand();
      await grow(bed, { ...beans, plan: { sowDirect: due } });
      await open();
      await press(/^Sow broad beans/);
      await press('It was on another day');
      await write('Done on', '2027-03-15');
      await press('Done');
      const dialog = await screen.findByRole('dialog', { name: parsnips });
      fireEvent.click(within(dialog).getByRole('button', { name: 'It came to nothing' }));
      await screen.findByRole('button', { name: /^(Mon )?15 Mar/, pressed: true });
      await press('Something else');
      await press('Save');
      await waitFor(async () => expect((await stateOf(old.id))?.clear).toBe('2027-03-15'));
    });

    it('is asked after again when the sowing was undone', async () => {
      const { bed } = await stand();
      await grow(bed, { ...beans, plan: { sowDirect: due } });
      await open();
      await pressOn(() => boxOf('Sow broad beans'));
      await screen.findByRole('dialog', { name: parsnips });
      await press('Close');
      await press('Undo');
      await waitFor(() => expect(boxOf('Sow broad beans')).toHaveProperty('checked', false));
      await pressOn(() => boxOf('Sow broad beans'));
      await screen.findByRole('dialog', { name: parsnips });
    });

    it('did not come to nothing once some of it was picked', async () => {
      const { bed, old } = await stand();
      await repo.add('harvests', {
        plantingId: old.id,
        bedId: bed.id,
        date: '2026-12-01',
        quantity: { kind: 'count', n: 3 },
      });
      await grow(bed, { ...beans, plan: { sowDirect: due } });
      await open();
      await pressOn(() => boxOf('Sow broad beans'));
      const dialog = await screen.findByRole('dialog', { name: parsnips });
      expect(within(dialog).queryByRole('button', { name: 'It came to nothing' })).toBeNull();
      expect(within(dialog).getByRole('button', { name: 'Picked and used' })).toBeTruthy();
    });

    it('is not asked after for a seedbed, whose plants move on', async () => {
      const { bed } = await stand();
      const plan = { sowDirect: due, plantOut: { from: '2027-06-10', to: '2027-07-10' } };
      const leeks = { cropId: 'leek', methodId: 'direct-sow', actual: {}, plan } as const;
      const sown = await grow(bed, leeks);
      await open();
      await pressOn(() => boxOf('Sow leeks'));
      await waitFor(async () => expect((await stateOf(sown.id))?.sowDirect).toBe('2027-03-20'));
      expect(screen.queryByRole('dialog', { name: parsnips })).toBeNull();
    });
  });

  it('asks whether a crop that nobody sowed went in, and leaves it out if not', async () => {
    comeOn('2026-07-10');
    await grow(await aBedOfOurs(), {
      cropId: 'parsnip',
      methodId: 'direct-sow',
      actual: {},
      plan: { sowDirect: { from: '2026-04-01', to: '2026-04-20' } },
    });
    await open();
    fireEvent.click(await screen.findByRole('checkbox', { name: /Did you sow parsnips/ }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Did you sow parsnips?' }));
    const yes = dialog.getByRole('button', { name: 'Yes, it’s in' }) as HTMLButtonElement;
    expect(yes.disabled).toBe(true);
    fireEvent.click(dialog.getByRole('button', { name: 'No, not this year' }));
    await waitFor(async () =>
      expect((await plantings()).get('parsnip')).toMatchObject({ failed: true, actual: {} }),
    );
    await waitFor(() => expect(screen.queryByText(/Did you sow/)).toBeNull());
    expect(await screen.findByRole('button', { name: 'What could go there?' })).toBeTruthy();
  });

  it('gives up plants in pots without a day or a cause that nobody said', async () => {
    comeOn('2026-07-10');
    const row = await grow(await aBedOfOurs(), {
      cropId: 'tomato',
      methodId: 'indoor-sow',
      actual: { sowIndoors: '2026-04-05' },
      plan: { plantOut: { from: '2026-05-25', to: '2026-06-10' } },
    });
    const task = { plantingId: row.id } as Task;
    await leaveOut('Left out', [task], { library: builtInCatalogue });
    const { actual, failed, failedWhy } = (await plantings()).get('tomato') as Planting;
    expect([actual, failed, failedWhy]).toEqual([{ sowIndoors: '2026-04-05' }, true, undefined]);
  });

  it('puts a crop first whose last chance is near', async () => {
    comeOn('2026-05-02');
    await grow(await aBedOfOurs(), {
      cropId: 'parsnip',
      methodId: 'direct-sow',
      actual: {},
      plan: { sowDirect: { from: '2026-04-01', to: '2026-04-20' } },
    });
    await open();
    const list = await screen.findByRole('list', { name: 'Last chance this year' });
    expect(within(list).getByText('Sow parsnips')).toBeTruthy();
    expect(within(list).getByText(/last chance/i)).toBeTruthy();
  });

  it('never drops a job of one’s own that repeats', async () => {
    comeOn('2026-12-28');
    await aBedOfOurs();
    const due = '2026-10-02';
    for (const title of ['A', 'B', 'C', 'D']) await repo.add('customTasks', { title, due });
    await repo.add('customTasks', { title: 'Service the mower', due, repeat: 'yearly' });
    await repo.add('customTasks', { title: 'Strim', due, repeat: 'weekly' });
    await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Catch up on all 6' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Catch up' }));
    for (const item of within(dialog.getByRole('list', { name: 'Overdue jobs' })).getAllByRole(
      'listitem',
    )) {
      const name = within(item).queryByText('Strim') ? 'Done' : 'Skip it';
      fireEvent.click(within(item).getByRole('radio', { name }));
    }
    expect(dialog.getAllByText('It waits for its next time.')).toHaveLength(1);
    expect(dialog.getAllByText(/so it is deleted/)).toHaveLength(4);
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Catch up/ })).toBeNull());
    const left = (await db.customTasks.toArray()).filter(({ deletedAt }) => deletedAt === null);
    expect(left.map(({ title, due }) => [title, due]).sort()).toEqual([
      ['Service the mower', '2027-10-02'],
      ['Strim', '2027-01-01'],
    ]);
  });

  it('waters what was planted after the time was chosen, and says that its cloche is new', async () => {
    comeOn('2026-06-18', () => ({ minC: 12, maxC: 22, soilC: 18 }));
    await grow(await aBedOfOurs(), {
      cropId: 'courgette',
      methodId: 'plants',
      actual: {},
      plan: { plantOut: { from: '2026-06-10', to: '2026-06-20' } },
    });
    for (const title of ['A', 'B']) await repo.add('customTasks', { title, due: '2026-06-18' });
    await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Pick jobs for the time you have' }));
    fireEvent.click(screen.getByRole('radio', { name: '1 hour' }));
    await screen.findByText(/ takes? about /);
    fireEvent.click(await screen.findByRole('checkbox', { name: /^Done: Plant/ }));
    expect(
      await screen.findByRole('checkbox', { name: 'Watered: Bed 1' }, { timeout: 5000 }),
    ).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: /left for another day$/ }));
    expect(screen.getAllByText(/This came up after you chose your time/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/there is no room/)).toBeNull();
  });

  it('still says which beds can wait for rain when there is a time', async () => {
    comeOn('2026-06-18', (day) => {
      if (day === -20) return { rainMm: 60 };
      return day === 1 ? { rainMm: 25, rainProb: 90, code: 63 } : {};
    });
    await chardIn('Bed 1', 'Bed 2');
    for (const title of ['A', 'B']) await repo.add('customTasks', { title, due: '2026-06-18' });
    await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Pick jobs for the time you have' }));
    fireEvent.click(screen.getByRole('radio', { name: '1 hour' }));
    await screen.findByText(/ takes? about /);
    expect(screen.getByRole('list', { name: 'Beds that can wait for rain' })).toBeTruthy();
  });

  it('keeps to the jobs that there is time for, and does not fill up again', async () => {
    comeOn('2026-12-28');
    await aBedOfOurs();
    for (const title of ['A', 'B', 'C', 'D'])
      await repo.add('customTasks', { title, due: '2026-12-28' });
    await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Pick jobs for the time you have' }));
    fireEvent.click(screen.getByRole('radio', { name: '30 min' }));
    expect(await screen.findByText('2 jobs take about 30 minutes.')).toBeTruthy();
    expect(screen.getAllByRole('checkbox', { name: /^Done: / })).toHaveLength(2);
    expect(screen.getAllByText(/About 15 minutes\.$/)).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: /^Show \d+ jobs left for another day$/ }));
    const left = within(screen.getByRole('list', { name: 'Left for another day' }));
    expect(left.getAllByText(/there is no room for that/)).toHaveLength(2);

    // The app is closed and opened again.
    cleanup();
    await open();
    const boxes = await screen.findAllByRole('checkbox', { name: /^Done: / });
    expect(boxes).toHaveLength(2);
    for (const box of boxes) fireEvent.click(box);
    expect(
      await screen.findByText('That was all. Choose again if you have longer.', undefined, {
        timeout: 5000,
      }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: '30 min' }));
    expect(await screen.findByText('2 jobs take about 30 minutes.')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'All' }));
    await waitFor(() => expect(screen.queryByText(/take about/)).toBeNull());
    expect(screen.getAllByRole('checkbox', { name: /^Done: / })).toHaveLength(3);
  });

  it('does not say that a crop which was picked came to nothing', () => {
    const crop = builtInCatalogue.crop('beetroot') as Crop;
    const row = { id: 'p', actual: {}, plan: {} } as Planting;
    const can = (actual: Planting['actual'], harvests: Harvest[] = []) =>
      canComeToNothing(crop, 'p', { plantings: [{ ...row, actual }], harvests });
    expect(can({ sowDirect: '2026-05-08' })).toBe(true);
    expect(can({ firstHarvest: '2026-08-20' })).toBe(false);
    expect(can({}, [{ plantingId: 'p', date: '2026-08-20' } as Harvest])).toBe(false);
  });
});
