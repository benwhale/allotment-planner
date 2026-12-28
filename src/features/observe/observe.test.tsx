import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import { grown } from '@/domain/forecast/test-season';
import type { Bed, New, Planting } from '@/domain/types';
import { aBed, aPlot } from '@/test/db';
import { Toaster } from '@/ui/Toast';
import { ObserveAction } from './ObserveAction';
import { WatchPlanting } from './Sections';
import { AdjustmentsCard, QuestionsCard } from './TodayCards';

// Every step reads and writes the whole plot, which can take a while on a busy machine.
configure({ asyncUtilTimeout: 3000 });

let bed: Bed;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
  await Promise.all(db.tables.map((t) => t.clear()));
  const { result: plot } = await repo.add('plots', aPlot());
  ({ result: bed } = await repo.add('beds', aBed(plot.id)));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const comeOn = (today: string) => vi.setSystemTime(Date.parse(`${today}T09:30Z`));

/** Puts a planting in the bed, as `grown` makes it. */
async function put(planting: Planting, over: Partial<New<Planting>> = {}) {
  const { id: _, createdAt, updatedAt, deletedAt, rev, ...row } = planting;
  return (await repo.add('plantings', { ...row, plotId: bed.plotId, bedId: bed.id, ...over }))
    .result.id;
}

const open = (what: React.ReactNode) =>
  render(
    <MemoryRouter>
      {what}
      <Toaster />
    </MemoryRouter>,
  );
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const press = async (name: string | RegExp) => fireEvent.click(await button(name));
const sightings = async () =>
  (await db.observations.toArray()).filter(({ deletedAt }) => deletedAt === null);

describe('questions on Today', () => {
  const beans = () => put(grown('broad-bean', 'direct-sow', '2026-03-10'));

  it('keep "Not yet", and do not ask again the same day', async () => {
    comeOn('2026-05-28');
    const plantingId = await beans();
    open(<QuestionsCard />);
    await screen.findByRole('group', { name: /^Broad beans: .* yet\?$/ });
    await press('Not yet');
    await waitFor(() => expect(screen.queryByRole('group')).toBeNull());
    expect(await sightings()).toMatchObject([{ plantingId, notYet: true, date: '2026-05-28' }]);
  });

  it('can be skipped, which says nothing about the crop', async () => {
    comeOn('2026-05-28');
    await beans();
    open(<QuestionsCard />);
    await press('Skip');
    await waitFor(() => expect(screen.queryByRole('group')).toBeNull());
    expect(await sightings()).toEqual([]);
    expect(await db.taskStates.toArray()).toMatchObject([
      { state: 'snoozed', until: '2026-06-07', doneAt: '2026-05-28' },
    ]);
  });

  it('know patchy seedlings from none', async () => {
    comeOn('2026-05-02');
    await put(grown('carrot', 'direct-sow', '2026-04-10'));
    open(<QuestionsCard />);
    await screen.findByRole('group', { name: 'Any sign of the carrots yet?' });
    await button('Nothing yet');
    await press('Patchy');
    await waitFor(async () =>
      expect(await sightings()).toMatchObject([{ milestone: 'germinated', extent: 'some' }]),
    );
  });

  it('lead from "Ready" to the harvest', async () => {
    comeOn('2026-06-20');
    const plantingId = await put(grown('garlic', 'autumn-sets', '2025-10-20'));
    await repo.add('observations', { plantingId, date: '2026-06-05', milestone: 'dying-back' });
    open(<QuestionsCard />);
    await screen.findByRole('group', { name: 'Garlic: ready to lift yet?' });
    await press('Ready');
    await press('Log harvest');
    await waitFor(async () =>
      expect(await db.harvests.toArray()).toMatchObject([{ plantingId, date: '2026-06-20' }]),
    );
    expect(await sightings()).toContainEqual(
      expect.objectContaining({ plantingId, readiness: 'ready' }),
    );
    await waitFor(() => expect(screen.queryByRole('group')).toBeNull());
  });

  it('end the picking of a crop that is finished', async () => {
    comeOn('2026-09-01');
    const courgettes = grown('courgette', 'direct-sow', '2026-05-28');
    const id = await put(courgettes, {
      actual: { sowDirect: '2026-05-28', firstHarvest: '2026-07-20' },
    });
    await repo.add('harvests', {
      plantingId: id,
      date: '2026-08-10',
      quantity: { kind: 'count', n: 2 },
    });
    open(<QuestionsCard />);
    await press('Yes, finished');
    await waitFor(async () =>
      expect((await db.plantings.get(id))?.actual.lastHarvest).toBe('2026-09-01'),
    );
  });
});

describe('a change to the plan', () => {
  async function lateGarlic() {
    comeOn('2027-07-05');
    const garlic = await put(grown('garlic', 'autumn-sets', '2026-10-20'));
    const leek = grown('leek', 'indoor-sow', '2027-05-01');
    const plantOut = { from: '2027-07-12', to: '2027-07-19' };
    const leeks = await put(leek, {
      plan: { ...leek.plan, plantOut },
      pinned: [{ stage: 'plantOut', sooner: 0, start: '2027-05-01' }],
    });
    const milestone = 'dying-back' as const;
    const sight = { plantingId: garlic, date: '2027-07-04', milestone, notYet: true };
    await repo.add('observations', sight);
    return { garlic, leeks, plantOut };
  }

  it('is carried out with its job, and undone in one go', async () => {
    const { leeks, plantOut } = await lateGarlic();
    open(<AdjustmentsCard />);
    await press('Do that');
    await waitFor(async () =>
      expect((await db.plantings.get(leeks))?.plan.plantOut?.from).toBe('2027-07-19'),
    );
    expect(await db.customTasks.toArray()).toMatchObject([{ title: 'Pot on the leeks' }]);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Do that' })).toBeNull());
    await press('Undo');
    await button('Do that');
    expect((await db.plantings.get(leeks))?.plan.plantOut).toEqual(plantOut);
    expect((await db.customTasks.toArray()).filter((t) => !t.deletedAt)).toEqual([]);
  });

  it('can be one of the other ways, which settles it as well', async () => {
    await lateGarlic();
    open(<AdjustmentsCard />);
    await press('Other ways');
    await press(/^Lift all of the garlic by/);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Do that' })).toBeNull());
    const [state, ...others] = await db.taskStates.toArray();
    expect(state).toMatchObject({ state: 'done' });
    expect(others).toEqual([]);
  });

  it('leaves the beans planned among the sweetcorn when that is sown again', async () => {
    comeOn('2027-06-05');
    const corn = await put(grown('sweetcorn', 'direct-sow', '2027-05-10'));
    const beans = grown('climbing-french-bean', 'direct-sow', '2027-06-12', { actual: {} });
    const guest = await put(beans, { hostId: corn });
    const sight = { milestone: 'germinated', notYet: true, date: '2027-06-05' } as const;
    await repo.add('observations', { ...sight, plantingId: corn });
    open(<AdjustmentsCard />);
    await press('Do that');
    await waitFor(async () => expect((await db.plantings.get(corn))?.failed).toBe(true));
    const again = (await db.plantings.toArray()).find(
      ({ id, cropId }) => cropId === 'sweetcorn' && id !== corn,
    );
    expect(await db.plantings.get(guest)).toMatchObject({ hostId: again?.id, deletedAt: null });
    expect(again).not.toHaveProperty('guests');
    await press('Undo');
    await waitFor(async () => expect((await db.plantings.get(guest))?.hostId).toBe(corn));
  });

  it('sows what the grow list has instead, as often as that says, in one linked series', async () => {
    comeOn('2027-06-20');
    const actual = { sowIndoors: '2027-03-25', plantOut: '2027-06-01', clear: '2027-06-20' };
    await put(grown('tomato', 'indoor-sow', '2027-03-25'), { failed: true, actual });
    const wish = { cropId: 'beetroot', seasonYear: 2027, plants: 10, succession: true };
    const { result: item } = await repo.add('growItems', {
      ...wish,
      plotId: bed.plotId,
      mustHave: true,
      varietyId: 'boltardy',
    });
    open(<AdjustmentsCard />);
    await screen.findByText(/Sown \d times, as on your grow list/);
    await press('Do that');
    const rows = async () =>
      (await db.plantings.toArray())
        .filter(({ cropId, deletedAt }) => cropId === 'beetroot' && deletedAt === null)
        .sort((a, b) => (a.successionIndex ?? 0) - (b.successionIndex ?? 0));
    await waitFor(async () => expect((await rows()).length).toBeGreaterThan(1));
    const series = await rows();
    for (const [successionIndex, row] of series.entries()) {
      expect(row).toMatchObject({
        ...{ growItemId: item.id, varietyId: 'boltardy', plantCount: 10, successionIndex },
        successionGroupId: series[0]?.id,
      });
    }
    await press('Undo');
    await waitFor(async () => expect(await rows()).toEqual([]));
  });

  it('does not come back for the same delay once it was turned down', async () => {
    const { leeks, plantOut } = await lateGarlic();
    open(<AdjustmentsCard />);
    await press('Leave the plan');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Do that' })).toBeNull());
    expect(await db.taskStates.toArray()).toMatchObject([{ state: 'dismissed' }]);
    expect((await db.plantings.get(leeks))?.plan.plantOut).toEqual(plantOut);
  });
});

describe('observing a crop', () => {
  const inBed = () => <ObserveAction target={{ kind: 'bed', id: bed.id }} onDone={() => {}} />;

  it('takes a milestone back when its box is cleared, and keeps the height noted with it', async () => {
    comeOn('2026-05-28');
    const plantingId = await put(grown('broad-bean', 'direct-sow', '2026-03-10'));
    open(inBed());
    const box = await screen.findByRole('checkbox', { name: 'Seen today: first flowers open' });
    fireEvent.click(box);
    fireEvent.click(box);
    await waitFor(async () =>
      expect(await sightings()).toMatchObject([{ plantingId, milestone: 'first-flower' }]),
    );
    fireEvent.click(await screen.findByRole('checkbox', { name: 'First flowers open' }));
    await waitFor(async () => expect(await sightings()).toEqual([]));
  });

  it('asks how tall only what is tall enough to tell', async () => {
    comeOn('2026-06-20');
    await put(grown('beetroot', 'direct-sow', '2026-04-20'));
    open(inBed());
    await screen.findByText('How is it doing?');
    expect(screen.queryByText('How tall is it?')).toBeNull();
    cleanup();
    await put(grown('sweetcorn', 'indoor-sow', '2026-04-25'), {
      actual: { sowIndoors: '2026-04-25', plantOut: '2026-05-28' },
    });
    open(inBed());
    await press(/^Sweetcorn/);
    await press('Knee, about 50 cm');
    await waitFor(async () => expect(await sightings()).toMatchObject([{ heightCm: 50 }]));
  });

  it('says how sure the forecast is, and why', async () => {
    comeOn('2026-05-12');
    const id = await put(grown('broad-bean', 'direct-sow', '2026-03-10'));
    open(<WatchPlanting plantingId={id} />);
    await screen.findByText(/^Ready to pick about .*, most likely /);
    await screen.findByText(/^(Firm|Rough estimate|Early guess)$/);
    await screen.findByText(/^Look for this now: /);
  });

  it('shows a change to the plan on the pages of both crops', async () => {
    comeOn('2027-07-08');
    const garlic = await put(grown('garlic', 'autumn-sets', '2026-10-20'));
    const carrots = await put(grown('carrot', 'direct-sow', '2027-07-10'), { actual: {} });
    const sight = { date: '2027-07-07', milestone: 'dying-back' as const, notYet: true };
    await repo.add('observations', { plantingId: garlic, ...sight });
    for (const id of [garlic, carrots]) {
      open(<WatchPlanting plantingId={id} />);
      await screen.findByText(
        /^Bed 1\. Garlic: the ground comes free about .* later than planned\./,
      );
      cleanup();
    }
  });

  it('leaves out a plan that nobody has begun', async () => {
    comeOn('2026-03-01');
    const id = await put(grown('broad-bean', 'direct-sow', '2026-03-20'), { actual: {} });
    const { container } = open(<WatchPlanting plantingId={id} />);
    await new Promise((done) => setTimeout(done, 300));
    expect(container.textContent).toBe('');
  });
});
