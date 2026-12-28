/** Crops that share their ground, as they are stored: planned, moved and taken out together. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { db, repo } from '@/db';
import { amongOf, fitOf, hostOf } from '@/domain/sharing';
import type { Bed, GrowItem, Planting } from '@/domain/types';
import { fail } from '@/services/ending';
import { aBed as aNewBed, aPlot } from '@/test/db';
import { chosenFrom } from './components/use-sharing';
import { type Grown, grownFrom, placeIn } from './model/grown';
import { companionsOf, following, guestOptions, pickedOf, usualSharers } from './model/guests';
import { listedWith } from './model/known';
import { type Among, asPlanting, besides } from './model/mix';
import { leavingWith, nextTime } from './model/plan';
import { reshape, togetherWith } from './model/reshape';
import { proposalFor } from './model/subject';
import { growing, libraryCrop } from './model/test-grown';
import type { Own } from './model/when';
import {
  planAgain,
  removePlantings,
  replan,
  saveGuests,
  savePlantings,
  saveSpace,
  takeOut,
} from './writes';

const today = '2027-01-05';
const now = growing(today, { catalogue: builtInCatalogue });
const sisters = ['climbing-french-bean', 'winter-squash'];
let bed: Bed;
let otherBed: Bed;

beforeAll(async () => {
  await db.open();
  const { result: plot } = await repo.add('plots', aPlot());
  ({ result: bed } = await repo.add('beds', aNewBed(plot.id)));
  const shape = { type: 'rect', x: 400, y: 0, w: 600, h: 120 } as const;
  ({ result: otherBed } = await repo.add('beds', aNewBed(plot.id, { name: 'Bed 2', shape })));
});
afterEach(async () => {
  for (const { row } of await live()) await repo.remove('plantings', row.id);
  for (const { id } of await listed()) await repo.remove('growItems', id);
});

const isLive = ({ deletedAt }: Planting | GrowItem) => deletedAt === null;
const live = async (): Promise<Grown[]> =>
  (await db.plantings.toArray())
    .filter(isLive)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((row) => grownFrom(row, now) as Grown);
const listed = async () => (await db.growItems.toArray()).filter(isLive);
const byCrop = (all: readonly Grown[]) => new Map(all.map((g) => [g.crop.id, g]));
const cropsOf = (all: readonly { cropId: string }[]) => all.map(({ cropId }) => cropId).sort();
const place = (to = bed, others: readonly Grown[] = []) => placeIn(to, others, now);

const proposeCorn = (own: Own = {}, to = bed) =>
  proposalFor({ crop: libraryCrop('sweetcorn'), variety: undefined }, own, place(to));

/** What is ticked to go in among something, as the form has it. */
const picked = (among: Among, ids: readonly string[], items: readonly GrowItem[] = []) =>
  pickedOf(
    guestOptions(among, ids, place(), {
      cropOf: builtInCatalogue.crop,
      itemFor: (guest) => listedWith(guest, {}, items, [], today),
    }),
  );

/** Plans sweetcorn with other crops among it, and hands back what is stored. */
async function plan(ids: readonly string[] = sisters, items: readonly GrowItem[] = []) {
  const proposal = proposeCorn();
  const main = asPlanting(proposal, place(), { id: 'main', plotId: bed.plotId, bedId: bed.id });
  const guests = picked([main as Grown], ids, items);
  const historyId = await savePlantings({ proposal, bed, variety: {}, asked: {} }, 'Plan', {
    guests: guests.map((guest) => chosenFrom(guest, bed)),
  });
  const all = await live();
  const corn = all.find((g) => g.crop.id === 'sweetcorn') as Grown;
  return { guests, all, corn, historyId: historyId as number };
}

const list = async (cropId: string, over: Partial<GrowItem> = {}) =>
  (await repo.add('growItems', { plotId: bed.plotId, cropId, seasonYear: 2027, ...over })).result;

describe('crops that are planned together', () => {
  it('are one planting each, on the ground of the main crop, and one step for undo', async () => {
    const { all, corn, guests, historyId } = await plan();
    expect(all.map((g) => [g.crop.id, g.row.hostId])).toEqual([
      ['sweetcorn', undefined],
      ['climbing-french-bean', corn.row.id],
      ['winter-squash', corn.row.id],
    ]);
    // They stand where the form showed them.
    const shown = companionsOf(guests).map(({ fit }) => fit.positions);
    expect(all.slice(1).map((g) => fitOf(g, bed, all).positions)).toEqual(shown);
    await repo.undo({ historyId });
    expect(await live()).toEqual([]);
  });

  it('are the ones on the grow list, with the varieties that it names', async () => {
    const item = await list('winter-squash', { varietyId: 'uchiki-kuri' });
    const { all } = await plan(sisters, [item]);
    const { row } = byCrop(all).get('winter-squash') as Grown;
    expect(row).toMatchObject({ growItemId: item.id, varietyId: 'uchiki-kuri' });
    expect(byCrop(all).get('climbing-french-bean')?.row).not.toHaveProperty('growItemId');
  });

  it('can have others join them later', async () => {
    const { all, corn } = await plan(['climbing-french-bean']);
    const more = picked(amongOf(corn, all), ['lettuce-hearting', 'winter-squash']);
    await saveGuests(
      more.map((guest) => chosenFrom(guest, bed)),
      'More',
    );
    const after = await live();
    expect(after).toHaveLength(4);
    expect(after.slice(1).every((g) => hostOf(g, after) === after[0])).toBe(true);
  });
});

describe('a new main crop', () => {
  /** Plans sweetcorn for the bed as it is, with whatever the app would have it share that with. */
  async function add(there: readonly Grown[]) {
    const around = { bed, place: place(bed, there), all: there };
    const { crop } = proposeCorn();
    const sharers = usualSharers({ crop }, around);
    const proposal = proposalFor({ crop, variety: undefined }, { ...sharers }, around.place);
    const followers = following([], proposal, bed, undefined, there, around.place);
    const chosen = { proposal, bed, variety: {}, asked: {} };
    const historyId = await savePlantings(chosen, 'Plan', { followers });
    const all = await live();
    const corn = all.at(-1) as Grown;
    return { followers, historyId: historyId as number, all, corn };
  }

  it('takes in what is planned in its bed, and one undo gives that its own ground back', async () => {
    const squash = libraryCrop('winter-squash');
    const alone = proposalFor({ crop: squash, variety: undefined }, {}, place());
    const item = await list('winter-squash');
    const chosen = { proposal: alone, bed, variety: {}, asked: {}, growItemId: item.id };
    await savePlantings(chosen, 'Plan');
    const [before] = (await live()) as [Grown];
    const { all, corn, followers, historyId } = await add([before]);
    expect(all.map((g) => [g.crop.id, g.row.hostId])).toEqual([
      ['winter-squash', corn.row.id],
      ['sweetcorn', undefined],
    ]);
    const [after] = all as [Grown];
    expect(hostOf(after, all)).toBe(corn);
    // It stands where the form showed it, and is still the one on the grow list.
    expect(fitOf(after, bed, all).positions).toEqual(followers[0]?.fit.positions);
    expect(after.row).toMatchObject({ id: before.row.id, growItemId: item.id });
    await repo.undo({ historyId });
    const [{ row }] = (await live()) as [Grown];
    const { rev, updatedAt, ...stored } = before.row;
    expect(row).toMatchObject(stored);
    expect(row).not.toHaveProperty('hostId');
  });

  it('can take the place of one that failed, among the same beans and squash', async () => {
    const { corn: lost } = await plan();
    await fail('Failed', { id: lost.row.id, crop: lost.crop }, { date: today, isRough: false });
    const { corn, all } = await add(await live());
    expect(corn.row.id).not.toBe(lost.row.id);
    const hosts = all.filter((g) => g.crop.id !== 'sweetcorn').map((g) => g.row.hostId);
    expect(hosts).toEqual([corn.row.id, corn.row.id]);
  });
});

describe('a plan with others among it', () => {
  it('takes them along to another bed, and one undo brings them all back', async () => {
    const { all, corn } = await plan();
    const proposal = proposeCorn({}, otherBed);
    const followers = following([corn], proposal, otherBed, bed, all, place(otherBed));
    const chosen = { proposal, bed: otherBed, variety: {}, asked: {} };
    const historyId = await replan([corn], chosen, 'Move', { followers });
    const moved = await live();
    expect(moved.map((g) => g.row.bedId)).toEqual([otherBed.id, otherBed.id, otherBed.id]);
    expect(moved.map((g) => g.row.id)).toEqual(all.map((g) => g.row.id));
    // The bed is twice as long, and there are as many plants as there is room for.
    const [before, after] = [all, moved].map((some) => some.map((g) => g.row.plantCount ?? 0));
    expect(before?.every((count, i) => count < (after?.[i] ?? 0))).toBe(true);
    await repo.undo({ historyId: historyId as number });
    expect((await live()).map((g) => g.row)).toMatchObject(
      all.map(({ row: { rev, updatedAt, ...row } }) => row),
    );
  });

  it('goes to another year with them, and the grow list knows', async () => {
    const items = [await list('winter-squash'), await list('climbing-french-bean')];
    const { all, corn } = await plan(sisters, items);
    const proposal = proposeCorn({ start: { from: '2028-04-01', to: '2028-04-30' } });
    const followers = following([corn], proposal, bed, bed, all, place());
    const chosen = { proposal, bed, variety: {}, asked: {} };
    const historyId = await replan([corn], chosen, 'Next year', { followers });
    const seasons = async () => [
      (await live()).map((g) => g.row.seasonYear),
      (await listed()).map(({ seasonYear }) => seasonYear),
    ];
    expect(await seasons()).toEqual([
      [2028, 2028, 2028],
      [2028, 2028],
    ]);
    await repo.undo({ historyId: historyId as number });
    expect(await seasons()).toEqual([
      [2027, 2027, 2027],
      [2027, 2027],
    ]);
  });

  it('is planned again with them when it was missed', async () => {
    const item = await list('winter-squash');
    const beans = await list('climbing-french-bean');
    const { corn } = await plan(sisters, [item, beans]);
    const late = growing('2027-08-01', { catalogue: builtInCatalogue });
    const missed = (await live()).map((g) => grownFrom(g.row, late) as Grown);
    const [main] = missed as [Grown];
    expect(main.row.id).toBe(corn.row.id);
    // The squash has been put on the list of the next season since.
    const wanted = await list('winter-squash', { seasonYear: 2028 });
    const known = { items: [item, beans, wanted], plantings: missed };
    const historyId = await planAgain(nextTime(main, bed, missed), main, known, 'Again');
    const again = (await live()).map((g) => grownFrom(g.row, late) as Grown);
    expect(again.map((g) => [g.expectation.lapsed, g.row.seasonYear])).toEqual([
      [false, 2028],
      [false, 2028],
      [false, 2028],
    ]);
    expect(again.slice(1).every((g) => hostOf(g, again) === again[0])).toBe(true);
    expect(byCrop(again).get('winter-squash')?.row.growItemId).toBe(wanted.id);
    // The beans are not on that list yet, so those that were wanted this year are.
    expect(byCrop(again).get('climbing-french-bean')?.row.growItemId).toBe(beans.id);
    const seasonOf = async (id: string) => (await db.growItems.get(id))?.seasonYear;
    expect(await seasonOf(beans.id)).toBe(2028);
    expect(await seasonOf(item.id)).toBe(2027);
    await repo.undo({ historyId: historyId as number });
    expect(await seasonOf(beans.id)).toBe(2027);
    expect((await live()).map((g) => g.row.plan)).toEqual(missed.map((g) => g.row.plan));
  });

  it('puts them all on the grow list when it is taken out of its bed', async () => {
    const item = await list('winter-squash');
    const { all, corn } = await plan(sisters, [item]);
    const along = leavingWith([corn], all, [item]);
    await takeOut([corn], undefined, bed, 'Out', { along });
    expect(await live()).toEqual([]);
    const after = await listed();
    expect(cropsOf(after)).toEqual(['climbing-french-bean', 'sweetcorn', 'winter-squash']);
    expect(after.find(({ cropId }) => cropId === 'winter-squash')?.id).toBe(item.id);
  });

  it('only lets go of one that the grow list has another planting for', async () => {
    const item = await list('winter-squash');
    const { all, corn } = await plan(sisters, [item]);
    const squash = byCrop(all).get('winter-squash') as Grown;
    const elsewhere = { ...squash, row: { ...squash.row, id: 'elsewhere', hostId: undefined } };
    const along = leavingWith([corn], [...all, elsewhere], [item]);
    await takeOut([corn], undefined, bed, 'Out', { along });
    expect(await live()).toEqual([]);
    const after = (await listed()).filter(({ cropId }) => cropId === 'winter-squash');
    expect(after.map(({ id }) => id)).toEqual([item.id]);
  });

  it('takes them off the list as well when all of them are dropped', async () => {
    const item = await list('winter-squash');
    const { all, corn } = await plan(sisters, [item]);
    const along = leavingWith([corn], all, [item]);
    const historyId = await removePlantings([corn], 'Drop', undefined, { along });
    expect([await live(), await listed()]).toEqual([[], []]);
    await repo.undo({ historyId: historyId as number });
    expect([(await live()).length, (await listed()).length]).toEqual([3, 1]);
  });

  it('leaves them on their own when it goes alone', async () => {
    const { all, corn } = await plan();
    await removePlantings([corn], 'Drop');
    const left = await live();
    expect(left.map((g) => g.crop.id)).toEqual(sisters);
    expect(left.map((g) => hostOf(g, left))).toEqual([undefined, undefined]);
    // Beans that have nothing to climb stand in rows of their own.
    const [beans] = left as [Grown];
    expect(fitOf(byCrop(all).get('climbing-french-bean') as Grown, bed, all).pattern).toBe(
      'beside',
    );
    expect(fitOf(beans, bed, left).pattern).not.toBe('beside');
    expect(besides([corn], left)).toEqual([]);
  });
});

describe('the space of crops that share their ground', () => {
  const left = { type: 'rect', x: 0, y: 0, w: 150, h: 120 } as const;

  it('is changed and split for all of them in one step', async () => {
    await plan();
    const before = await live();
    const mix = togetherWith(before[1] as Grown, before);
    expect(mix).toHaveLength(3);

    const historyId = await saveSpace(reshape(mix, left, bed), 'Space');
    expect((await live()).map(({ row }) => row.region)).toEqual([left, left, left]);
    await repo.undo({ historyId: historyId as number });

    const split = await saveSpace(
      reshape(mix, { ...left, w: 300 }, bed, { isSplit: true }),
      'Split',
    );
    const after = await live();
    expect(after).toHaveLength(6);
    const hosts = after.filter(({ row }) => !row.hostId);
    expect(hosts).toHaveLength(2);
    for (const { row } of hosts) {
      const guests = after.filter((g) => g.row.hostId === row.id);
      expect(guests.map((g) => g.row.region)).toEqual([row.region, row.region]);
    }
    const [one, other] = hosts;
    expect(other?.row.plan).toEqual(one?.row.plan);
    expect(other?.row.growItemId).toBe(one?.row.growItemId);

    await repo.undo({ historyId: split as number });
    expect(await live()).toHaveLength(3);
  });
});
