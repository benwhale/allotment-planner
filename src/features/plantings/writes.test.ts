import { beforeAll, describe, expect, it } from 'vitest';
import { db, repo } from '@/db';
import { daysBetween } from '@/domain/dates';
import { leek, lettuce, rhubarb } from '@/domain/schedule/test-crops';
import type { Bed, Crop, Planting } from '@/domain/types';
import { aBed as aNewBed, aPlot } from '@/test/db';
import { type Grown, grownFrom, placeIn } from './model/grown';
import { propose, usualWish, type Wish } from './model/propose';
import { stepsOf } from './model/steps';
import { growing } from './model/test-grown';
import {
  confirmPlanting,
  markStage,
  moveStage,
  planAgain,
  removePlantings,
  resetStage,
  savePlantings,
  setFailed,
  setNotes,
  setVariety,
} from './writes';

const today = '2027-01-05';
let bed: Bed;

beforeAll(async () => {
  await db.open();
  const { result: plot } = await repo.add('plots', aPlot());
  ({ result: bed } = await repo.add('beds', aNewBed(plot.id)));
});

const live = async () => {
  const rows = await db.plantings.toArray();
  return rows
    .filter((p) => p.deletedAt === null)
    .sort((a, b) => (a.successionIndex ?? 0) - (b.successionIndex ?? 0));
};
const grown = (row: Planting | undefined, on = today) => {
  if (!row) throw new Error('No planting');
  return grownFrom(row, growing(on)) as Grown;
};
const stored = async ({ row }: Grown) => (await db.plantings.get(row.id)) as Planting;

/** Plants in the empty bed and hands back what was stored. */
async function plant(crop: Crop, wish: Partial<Wish> = {}) {
  await removePlantings(
    (await live()).map((row) => grown(row)),
    'Start again',
  );
  const place = placeIn(bed, [], growing(today));
  const choice = { crop, variety: undefined };
  const proposal = propose(choice, { ...usualWish(choice, place), ...wish }, place);
  const historyId = await savePlantings(proposal, bed, {}, 'Plant');
  const rows = await live();
  return { proposal, historyId, rows, all: rows.map((row) => grown(row)) };
}

describe('planting', () => {
  it('stores what was proposed', async () => {
    const { proposal, rows } = await plant(leek);
    const [sowing] = proposal.sowings;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      bedId: bed.id,
      plotId: bed.plotId,
      cropId: 'leek',
      plan: sowing?.plan,
      plantCount: sowing?.fit.count,
      actual: {},
    });
    expect(rows[0]).not.toHaveProperty('successionGroupId');
    expect(rows[0]).not.toHaveProperty('pinned');
  });

  it('links repeat sowings, which one undo takes back together', async () => {
    const { rows, historyId } = await plant(lettuce, { repeat: { everyDays: 14, times: 4 } });
    expect(rows.map((r) => r.successionIndex)).toEqual([0, 1, 2, 3]);
    expect(new Set(rows.map((r) => r.successionGroupId))).toEqual(new Set([rows[0]?.id]));
    await repo.undo({ historyId: historyId as number });
    expect(await live()).toEqual([]);
  });
});

describe('ticking a step off', () => {
  it('notes the day, and lets it be taken back', async () => {
    const { all } = await plant(leek);
    const [one] = all as [Grown];
    await markStage(one, 'sowIndoors', '2027-02-20', 'Sown');
    expect((await stored(one)).actual).toEqual({ sowIndoors: '2027-02-20' });
    await markStage(one, 'sowIndoors', null, 'Not sown');
    expect((await stored(one)).actual).toEqual({});
  });

  it('keeps what was saved since the screen was drawn', async () => {
    const { all } = await plant(leek);
    const [one] = all as [Grown];
    await markStage(one, 'sowIndoors', '2027-02-20', 'Sown');
    // `one` still says that nothing has happened.
    await markStage(one, 'plantOut', '2027-06-02', 'Planted out');
    expect((await stored(one)).actual).toEqual({
      sowIndoors: '2027-02-20',
      plantOut: '2027-06-02',
    });
  });
});

describe('moving a step', () => {
  const dueOf = (g: Grown) => g.expectation.get('sowDirect')?.due.from as string;

  it('moves one sowing and leaves the others', async () => {
    const { all } = await plant(lettuce, { repeat: { everyDays: 14, times: 4 } });
    await moveStage(all.slice(1, 2), 'sowDirect', 7, 'Move');
    const now = (await live()).map((row) => grown(row));
    expect(now.map((g, i) => daysBetween(dueOf(all[i] as Grown), dueOf(g)))).toEqual([0, 7, 0, 0]);
  });

  it('moves several by as many days each, in one step for undo', async () => {
    const { all } = await plant(lettuce, { repeat: { everyDays: 14, times: 4 } });
    const historyId = await moveStage(all.slice(1), 'sowDirect', 7, 'Move');
    const moved = (await live()).map((row) => grown(row));
    expect(moved.map((g, i) => daysBetween(dueOf(all[i] as Grown), dueOf(g)))).toEqual([
      0, 7, 7, 7,
    ]);
    await repo.undo({ historyId: historyId as number });
    expect((await live()).map((row) => dueOf(grown(row)))).toEqual(all.map(dueOf));
  });

  it('moves the next season of old plants from the day that is on the screen', async () => {
    const { all } = await plant(rhubarb, { started: { as: 'planted', date: '2020-03-10' } });
    const [one] = all as [Grown];
    const season = (g: Grown) =>
      stepsOf(g, today).find((s) => s.stage === 'firstHarvest')?.window.from;
    expect(season(one)).toBe('2027-04-01');
    await moveStage([one], 'firstHarvest', 30, 'Move');
    const moved = grown(await stored(one));
    expect(season(moved)).toBe('2027-05-01');
    await resetStage(moved, 'firstHarvest', 'Reset');
    expect(season(grown(await stored(one)))).toBe('2027-04-01');
  });

  it('pins the date until it is reset', async () => {
    const { all } = await plant(leek);
    const [one] = all as [Grown];
    const before = await stored(one);
    await moveStage([one], 'plantOut', 10, 'Move');
    const pinned = await stored(one);
    expect(pinned.pinned?.map((p) => p.stage)).toEqual(['plantOut']);
    expect(grown(pinned).expectation.get('plantOut')?.pinned).toBe(true);
    await resetStage(grown(pinned), 'plantOut', 'Reset');
    expect(await stored(one)).not.toHaveProperty('pinned');
    expect((await stored(one)).plan).toEqual(before.plan);
  });

  it('plans to clear what would otherwise stay, and lets it stay again', async () => {
    const { all } = await plant(rhubarb, { started: { as: 'planted', date: '2024-03-10' } });
    const [one] = all as [Grown];
    const before = await stored(one);
    expect(one.ground?.until).toBeNull();
    // It has no day for that yet, so it is moved from today.
    await moveStage([one], 'clear', 30, 'Clear');
    const planned = grown(await stored(one));
    expect(planned.expectation.get('clear')).toMatchObject({ due: { from: '2027-02-04' } });
    expect(planned.ground?.until).toBe('2027-02-04');
    expect(planned.row.seasonYear).toBe(before.seasonYear);
    await resetStage(planned, 'clear', 'Stay');
    const after = await stored(one);
    expect(after.plan).toEqual(before.plan);
    expect(grown(after).ground?.until).toBeNull();
  });

  it('clears what is picked every year, and frees its ground', async () => {
    const { all } = await plant(rhubarb, { started: { as: 'planted', date: '2024-03-10' } });
    const [one] = all as [Grown];
    await markStage(one, 'clear', today, 'Cleared');
    expect(grown(await stored(one)).status).toBe('cleared');
    const place = placeIn(bed, [grown(await stored(one))], growing(today));
    expect(place.neighbours).toEqual([]);
  });

  it('counts a crop that moves over the turn of the year for the year it is picked in', async () => {
    const { all } = await plant(leek);
    const [one] = all as [Grown];
    const { seasonYear } = await stored(one);
    await moveStage([one], 'sowIndoors', 365, 'Move');
    expect((await stored(one)).seasonYear).toBe(seasonYear + 1);
  });
});

describe('the rest', () => {
  it('plans a missed crop for its next season', async () => {
    const { all } = await plant(leek);
    const [one] = all as [Grown];
    const late = grown(await stored(one), '2028-01-05');
    expect(late.expectation.lapsed).toBe(true);
    await planAgain(late, 'Again');
    const again = grown(await stored(one), '2028-01-05');
    expect(again.expectation.lapsed).toBe(false);
    expect(again.row.seasonYear).toBe(one.row.seasonYear + 1);
  });

  it('sets the variety of all the sowings, or takes it away', async () => {
    const { all } = await plant(lettuce, { repeat: { everyDays: 14, times: 3 } });
    await setVariety(all, { id: 'salad-bowl', name: 'Salad Bowl' }, 'Variety');
    expect((await live()).map((r) => r.varietyName)).toEqual([
      'Salad Bowl',
      'Salad Bowl',
      'Salad Bowl',
    ]);
    await setVariety(all.slice(0, 1), {}, 'Variety');
    const [first] = await live();
    expect(first).not.toHaveProperty('varietyId');
    expect(first).not.toHaveProperty('varietyName');
  });

  it('notes that it failed, that a guess is right, and what the user writes', async () => {
    const { all } = await plant(leek);
    const [one] = all as [Grown];
    await repo.update('plantings', one.row.id, { needsConfirm: true });
    await confirmPlanting(one, 'Right');
    await setFailed(one, true, 'Failed');
    await setNotes(one, '  Slugs again. ', 'Note');
    expect(await stored(one)).toMatchObject({ failed: true, notes: 'Slugs again.' });
    expect(await stored(one)).not.toHaveProperty('needsConfirm');
    await setFailed(one, false, 'Not failed');
    await setNotes(one, ' ', 'Note');
    expect(await stored(one)).not.toHaveProperty('failed');
    expect(await stored(one)).not.toHaveProperty('notes');
  });

  it('deletes several at once, and brings them back together', async () => {
    const { all } = await plant(lettuce, { repeat: { everyDays: 14, times: 4 } });
    const historyId = await removePlantings(all, 'Delete');
    expect(await live()).toEqual([]);
    await repo.undo({ historyId: historyId as number });
    expect(await live()).toHaveLength(4);
  });

  it('does nothing to a planting that is gone', async () => {
    const { all } = await plant(leek);
    await removePlantings(all, 'Delete');
    expect(await markStage(all[0] as Grown, 'sowIndoors', '2027-02-20', 'Sown')).toBeNull();
    expect(await removePlantings(all, 'Delete')).toBeNull();
  });
});
