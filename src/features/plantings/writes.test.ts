import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { db, repo } from '@/db';
import { daysBetween } from '@/domain/dates';
import { garlic, leek, lettuce, rhubarb, runnerBean } from '@/domain/schedule/test-crops';
import type { Bed, Crop, CropMethod, GrowItem, Planting } from '@/domain/types';
import { fail, takeBack } from '@/services/ending';
import { aBed as aNewBed, aPlot } from '@/test/db';
import { type Growing, type Grown, grownFrom, placeIn } from './model/grown';
import { askedOn, type Filled } from './model/known';
import { nextTime } from './model/plan';
import { propose, usualWish, type Wish } from './model/propose';
import { stepsOf } from './model/steps';
import { day, growing } from './model/test-grown';
import {
  confirmPlanting,
  listCrop,
  markStage,
  moveStage,
  planAgain,
  removePlantings,
  replan,
  resetStage,
  savePlantings,
  setNotes,
  setSupport,
  setVariety,
  takeOut,
  unlistCrop,
} from './writes';

const today = '2027-01-05';
const sketch = { scope: 'sketch' } as const;
let bed: Bed;
let otherBed: Bed;

beforeAll(async () => {
  await db.open();
  const { result: plot } = await repo.add('plots', aPlot());
  ({ result: bed } = await repo.add('beds', aNewBed(plot.id)));
  const shape = { type: 'rect', x: 400, y: 0, w: 300, h: 120 } as const;
  ({ result: otherBed } = await repo.add('beds', aNewBed(plot.id, { name: 'Bed 2', shape })));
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

/** What the form proposes for a bed that has nothing else in it. */
function chosen(
  crop: Crop,
  wish: Partial<Wish> = {},
  to = bed,
  variety: Filled['variety'] = {},
  opened: Filled = { own: {}, variety: {} },
) {
  const place = placeIn(to, [], growing(today));
  const choice = { crop, variety: undefined };
  const proposal = propose(choice, { ...usualWish(choice, place, wish), ...wish }, place);
  const planted = { crop, methodId: proposal.wish.method.id, variety };
  return { proposal, bed: to, variety, asked: askedOn({ own: wish, variety }, opened, planted) };
}

/** Plants in the empty bed and hands back what was stored. */
async function plant(crop: Crop, wish: Partial<Wish> = {}, item?: GrowItem) {
  await removePlantings(
    (await live()).map((row) => grown(row)),
    'Start again',
  );
  const { proposal, ...rest } = chosen(crop, wish);
  const historyId = await savePlantings({ proposal, ...rest, growItemId: item?.id }, 'Plant');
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

const april = { from: '2027-04-01', to: '2027-04-30' };

/** A crop on the grow list, and how it is stored by now. */
async function list(crop: Crop, over: Partial<GrowItem> = {}) {
  const row = { plotId: bed.plotId, cropId: crop.id, seasonYear: 2027, ...over };
  const { result } = await repo.add('growItems', row);
  return result;
}
const listed = async ({ id }: GrowItem) => {
  const row = await db.growItems.get(id);
  return row?.deletedAt === null ? row : undefined;
};
const wishes = async () =>
  (await db.growItems.toArray()).filter(({ deletedAt }) => deletedAt === null);

describe('a crop from the grow list', () => {
  it('is named by all its sowings, and the list notes what was asked for', async () => {
    const item = await list(lettuce);
    const repeat = { everyDays: 14, times: 3 };
    const { rows, historyId } = await plant(lettuce, { start: april, repeat }, item);
    expect(rows.map((r) => r.growItemId)).toEqual([item.id, item.id, item.id]);
    expect(await listed(item)).toMatchObject({ start: april, succession: true, seasonYear: 2027 });
    await repo.undo({ historyId: historyId as number });
    expect(await listed(item)).not.toHaveProperty('start');
    expect(await listed(item)).not.toHaveProperty('succession');
  });

  it('moves to the season that it is planned for', async () => {
    const item = await list(leek);
    await plant(leek, { start: { from: '2028-04-01', to: '2028-04-30' } }, item);
    expect((await listed(item))?.seasonYear).toBe(2028);
  });

  it('keeps the time that it is planned for, whatever season that counts for', async () => {
    const start = { from: '2027-10-01', to: '2027-10-31' };
    const item = await list(garlic, { start });
    const opened = { own: { start }, variety: {} };
    await savePlantings(
      { ...chosen(garlic, { start }, bed, {}, opened), growItemId: item.id },
      'Plant',
    );
    expect(await listed(item)).toMatchObject({ start, seasonYear: 2028 });
    // The same when the season is only noticed on the way back to the list.
    await repo.update('growItems', item.id, { seasonYear: 2027 });
    const all = (await live()).filter((row) => row.cropId === 'garlic').map((row) => grown(row));
    await takeOut(all, item, bed, 'Out');
    expect(await listed(item)).toMatchObject({ start, seasonYear: 2028 });
  });

  it('keeps what it knows and the form never showed', async () => {
    const known = { start: april, succession: true, varietyId: 'x', varietyName: 'X' };
    const item = await list(lettuce, known);
    const { all } = await plant(lettuce, {}, item);
    expect(await listed(item)).toMatchObject(known);
    await takeOut(all, item, bed, 'Out');
    expect(await listed(item)).toMatchObject(known);
  });

  it('is not changed by what is growing already', async () => {
    const item = await list(rhubarb, { start: april });
    await plant(rhubarb, { started: { as: 'planted', date: '2024-03-10' } }, item);
    expect(await listed(item)).toMatchObject({ start: april, seasonYear: 2027 });
  });
});

describe('changing a plan', () => {
  const again = async () => (await live()).map((row) => grown(row));

  it('changes the same planting, and keeps what else is known about it', async () => {
    const item = await list(leek);
    const { all } = await plant(leek, {}, item);
    const [one] = all as [Grown];
    await setNotes(one, 'From Dad', 'Note');
    const historyId = await replan(all, chosen(leek, { start: april }), 'Change');
    const [now, ...others] = await live();
    expect(others).toEqual([]);
    expect(now).toMatchObject({
      id: one.row.id,
      seed: one.row.seed,
      notes: 'From Dad',
      growItemId: item.id,
    });
    expect(now?.plan).not.toEqual(one.row.plan);
    expect((await listed(item))?.start).toEqual(april);
    await repo.undo({ historyId: historyId as number });
    expect((await stored(one)).plan).toEqual(one.row.plan);
    expect(await listed(item)).not.toHaveProperty('start');
  });

  it('moves it to another bed as it is, and the list still says what was asked for', async () => {
    const item = await list(leek);
    const { all } = await plant(leek, { start: april }, item);
    const [one] = all as [Grown];
    await repo.update('plantings', one.row.id, { needsConfirm: true, hostId: 'neighbour' });
    const { plan, pinned = [] } = one.row;
    await replan(all, chosen(leek, { kept: [{ plan, pinned }] }, otherBed), 'Move');
    const moved = await stored(one);
    expect(moved).toMatchObject({ bedId: otherBed.id, plan });
    // It was next to something in its old bed, and has been looked at now.
    expect(moved).not.toHaveProperty('hostId');
    expect(moved).not.toHaveProperty('needsConfirm');
    expect((await listed(item))?.start).toEqual(april);
  });

  it('adds repeat sowings to one that had none, and takes them away', async () => {
    const { all } = await plant(lettuce);
    const repeat = { everyDays: 14, times: 3 };
    await replan(all, chosen(lettuce, { repeat }), 'More');
    const three = await again();
    const id = all[0]?.row.id;
    expect(three.map((g) => [g.row.successionGroupId, g.row.successionIndex])).toEqual([
      [id, 0],
      [id, 1],
      [id, 2],
    ]);
    await replan(three, chosen(lettuce), 'One');
    expect((await live()).map((row) => row.id)).toEqual([id]);
  });

  it('leaves each sowing its own variety, until another is chosen for all of them', async () => {
    const [boltardy, chioggia] = [
      { id: 'boltardy', name: 'Boltardy' },
      { id: 'chioggia', name: 'Chioggia' },
    ];
    const repeat = { everyDays: 14, times: 3 };
    const { all } = await plant(lettuce, { repeat });
    await setVariety(all, boltardy, 'All');
    await setVariety(all.slice(1, 2), chioggia, 'Only this one');
    const opened = { own: { repeat }, variety: boltardy };
    const four = { repeat: { everyDays: 14, times: 4 } };
    await replan(await again(), chosen(lettuce, four, otherBed, boltardy, opened), 'Move');
    const names = async () => (await live()).map(({ varietyName }) => varietyName);
    expect(await names()).toEqual(['Boltardy', 'Chioggia', 'Boltardy', 'Boltardy']);
    await replan(await again(), chosen(lettuce, four, otherBed, chioggia, opened), 'Rename');
    expect(await names()).toEqual(['Chioggia', 'Chioggia', 'Chioggia', 'Chioggia']);
  });

  it('keeps what holds it up, until the usual one will do again', async () => {
    const june = { from: '2027-06-01', to: '2027-06-30' };
    const { all, rows } = await plant(runnerBean, { support: 'wigwam' });
    expect(rows).toMatchObject([{ support: 'wigwam', plantCount: 18 }]);
    await replan(all, chosen(runnerBean, { support: 'net', start: june }), 'Change');
    const [now] = await live();
    expect(now?.support).toBe('net');
    await replan([grown(now)], chosen(runnerBean, { start: june }), 'Change');
    expect((await live())[0]).not.toHaveProperty('support');
  });

  it('leaves the sowings alone that have been made', async () => {
    const { all } = await plant(lettuce, { repeat: { everyDays: 14, times: 4 } });
    await markStage(all[0] as Grown, 'sowDirect', '2027-03-28', 'Sown');
    const [sown, ...planned] = await again();
    const later = chosen(lettuce, {
      start: day('2027-05-10'),
      repeat: { everyDays: 14, times: 2 },
    });
    await replan(planned, later, 'Later');
    const rows = await live();
    expect(rows[0]).toEqual(sown?.row);
    expect(rows.map((r) => r.successionIndex)).toEqual([0, 1, 2]);
    expect(rows.slice(1).map((r) => r.plan.sowDirect?.from)).toEqual(['2027-05-10', '2027-05-24']);
  });
});

describe('a packet from the seed box', () => {
  const { catalogue: madeUp } = growing(today);
  const catalogue: Growing['catalogue'] = {
    crop: (id) => madeUp.crop(id) ?? builtInCatalogue.crop(id),
    variety: madeUp.variety,
  };
  const again = async () =>
    (await live()).map((row) => grownFrom(row, growing(today, { catalogue })) as Grown);
  // None of the made-up crops is grown from seed as well as from sets.
  const onion = builtInCatalogue.crop('onion') as Crop;
  const seed = { id: 'bedfordshire', name: 'Bedfordshire Champion', packetId: 'seed' };
  const fields = { varietyId: seed.id, varietyName: seed.name, seedPacketId: 'seed' };
  const wayOf = (id: CropMethod['id']) => onion.methods.find((m) => m.id === id) as CropMethod;
  const bySeed = { method: wayOf('indoor-sow') };
  const repeat = { everyDays: 14, times: 2 };

  beforeEach(async () => {
    await removePlantings(await again(), 'Start again');
  });

  it('is kept with each sowing and on the list, with the way of growing that it settles', async () => {
    const item = await list(onion);
    const plan = chosen(onion, { ...bySeed, repeat }, bed, seed);
    // The way followed from the packet. Nobody asked for it.
    const { methodId: _, ...asked } = plan.asked;
    expect(asked).toMatchObject(fields);
    await savePlantings({ ...plan, growItemId: item.id }, 'Plant');
    expect(await live()).toMatchObject([fields, fields]);
    expect(await listed(item)).toMatchObject({ ...fields, methodId: 'indoor-sow' });
  });

  it('is not told to the list when the app took it by itself', async () => {
    const item = await list(leek);
    const none: Filled = { own: {}, variety: {} };
    const plan = chosen(leek);
    const variety = { name: 'Musselburgh', packetId: 'packet' };
    const planted = { crop: leek, methodId: plan.proposal.wish.method.id, variety };
    const asked = askedOn(none, none, planted);
    await savePlantings({ ...plan, variety, asked, growItemId: item.id }, 'Plant');
    expect(await live()).toMatchObject([{ seedPacketId: 'packet', varietyName: 'Musselburgh' }]);
    expect(await listed(item)).not.toHaveProperty('seedPacketId');
    // It is on the list once the plan is taken out of its bed, as the variety is.
    await takeOut(await again(), item, bed, 'Out');
    expect(await listed(item)).toMatchObject({
      seedPacketId: 'packet',
      varietyName: 'Musselburgh',
    });
    expect(await listed(item)).not.toHaveProperty('methodId');
  });

  it('stays with a plan that is changed, until that needs something else', async () => {
    const item = await list(onion);
    await savePlantings({ ...chosen(onion, bySeed, bed, seed), growItemId: item.id }, 'Plant');
    const opened = { own: bySeed, variety: seed };
    const later = { ...bySeed, start: april };
    await replan(await again(), chosen(onion, later, otherBed, seed, opened), 'Move');
    expect(await live()).toMatchObject([{ ...fields, bedId: otherBed.id }]);
    // From sets instead. The form does not offer the seed any more, and keeps the variety.
    const sets = chosen(onion, { method: wayOf('sets') }, otherBed, seed, opened);
    const variety = { id: seed.id, name: seed.name };
    await replan(await again(), { ...sets, variety }, 'Sets');
    const [row] = await live();
    expect(row).toMatchObject({ methodId: 'sets', varietyId: seed.id });
    expect(row).not.toHaveProperty('seedPacketId');
    expect(await listed(item)).toMatchObject({ methodId: 'sets', varietyId: seed.id });
    expect(await listed(item)).not.toHaveProperty('seedPacketId');
  });

  it('goes with the variety, for one sowing or for all of them', async () => {
    const item = await list(lettuce);
    const { all } = await plant(lettuce, { repeat }, item);
    const packet = { name: 'Claret', packetId: 'claret' };
    await setVariety(all.slice(0, 1), packet, 'Only this one');
    expect((await live()).map((row) => row.seedPacketId)).toEqual(['claret', undefined]);
    expect(await listed(item)).not.toHaveProperty('seedPacketId');
    await setVariety(all, packet, 'All', item.id);
    expect((await live()).map((row) => row.seedPacketId)).toEqual(['claret', 'claret']);
    expect(await listed(item)).toMatchObject({ seedPacketId: 'claret', varietyName: 'Claret' });
    await setVariety(all, { name: 'Claret', packetId: null }, 'Not from the box', item.id);
    expect((await live()).map((row) => row.seedPacketId)).toEqual([undefined, undefined]);
    expect(await listed(item)).not.toHaveProperty('seedPacketId');
  });

  it('stays with what was sown from it when the others get another one', async () => {
    const item = await list(lettuce);
    const { all } = await plant(lettuce, { repeat: { everyDays: 14, times: 3 } }, item);
    const [first, second] = all as [Grown, Grown];
    const from = (packetId: string | null) => ({ name: 'Claret', packetId });
    const packets = async () => (await live()).map((row) => row.seedPacketId);
    await setVariety(all, from('old'), 'All', item.id);
    await markStage(first, 'sowDirect', today, 'Sown');
    // The first is sown from the old packet. The rest are to come from a new one.
    const [sown, ...waiting] = await again();
    await setVariety([...waiting, sown as Grown], from('new'), 'All', item.id);
    expect(await packets()).toEqual(['old', 'new', 'new']);
    // To save the first as it is takes nothing from the others, and nor does another variety for one.
    await setVariety(await again(), from('old'), 'All', item.id);
    expect(await packets()).toEqual(['old', 'new', 'new']);
    expect(await listed(item)).toMatchObject({ seedPacketId: 'new' });
    // Another variety is another packet, for all of them.
    await setVariety([second, sown as Grown], { name: 'Lollo Rossa', packetId: null }, 'All');
    expect(await packets()).toEqual([undefined, undefined, 'new']);
  });

  it('is on the list when the crop was planned straight into a bed', async () => {
    const before = await wishes();
    await savePlantings(chosen(onion, bySeed, bed, seed), 'Plant');
    await takeOut(await again(), undefined, bed, 'Out');
    const added = (await wishes()).filter(({ id }) => !before.some((item) => item.id === id));
    expect(added).toMatchObject([{ ...fields, methodId: 'indoor-sow' }]);
  });
});

describe('taking a plan out of its bed', () => {
  it('puts the crop back on the list with what was asked for since', async () => {
    const item = await list(leek);
    const { all } = await plant(leek, { start: april }, item);
    await setVariety(all, { id: 'musselburgh', name: 'Musselburgh' }, 'Variety', item.id);
    const named = (await live()).map((row) => grown(row));
    const historyId = await takeOut(named, item, bed, 'Out');
    expect(await live()).toEqual([]);
    expect(await listed(item)).toMatchObject({
      start: april,
      seasonYear: 2027,
      varietyId: 'musselburgh',
      varietyName: 'Musselburgh',
    });
    await repo.undo({ historyId: historyId as number });
    expect(await live()).toHaveLength(1);
  });

  it('puts it back without a variety when it was said to be any', async () => {
    const item = await list(lettuce, { varietyId: 'x', varietyName: 'X' });
    const { all } = await plant(lettuce, { repeat: { everyDays: 14, times: 2 } }, item);
    // What is said of one sowing does not go for the crop.
    await setVariety(all.slice(0, 1), {}, 'Only this one');
    expect(await listed(item)).toMatchObject({ varietyId: 'x', varietyName: 'X' });
    await setVariety(all, {}, 'All', item.id);
    await takeOut(all, item, bed, 'Out');
    expect(await listed(item)).not.toHaveProperty('varietyId');
    expect(await listed(item)).not.toHaveProperty('varietyName');
  });

  it('tells the list of a variety that it never heard of', async () => {
    const claret = { id: 'claret', name: 'Claret' };
    const names = { varietyId: 'claret', varietyName: 'Claret' };
    const again = async () => (await live()).map((row) => grown(row));
    // Noted for some that were said to be growing already, which was a mistake.
    const item = await list(lettuce);
    const started = { as: 'sown', date: '2026-12-20' } as const;
    await removePlantings(await again(), 'Start again');
    await savePlantings(
      { ...chosen(lettuce, { started }, bed, claret), growItemId: item.id },
      'Growing',
    );
    expect(await listed(item)).not.toHaveProperty('varietyId');
    await markStage((await again())[0] as Grown, 'sowDirect', null, 'Not sown');
    await takeOut(await again(), item, bed, 'Out');
    expect(await listed(item)).toMatchObject(names);
    // Noted for one sowing, of which the other has gone since.
    const other = await list(lettuce, { varietyId: 'x', varietyName: 'X' });
    const { all } = await plant(lettuce, { repeat: { everyDays: 14, times: 2 } }, other);
    await setVariety(all.slice(1), claret, 'Only this one');
    const historyId = await takeOut(await again(), other, bed, 'Both out');
    expect((await listed(other))?.varietyId).toBe('x');
    await repo.undo({ historyId: historyId as number });
    await removePlantings(all.slice(0, 1), 'Drop one');
    await takeOut(await again(), other, bed, 'Out');
    expect(await listed(other)).toMatchObject(names);
  });

  it('puts one on the list that was planned straight into the bed', async () => {
    const before = await wishes();
    const { all } = await plant(lettuce, { repeat: { everyDays: 14, times: 3 } });
    await takeOut(all, undefined, bed, 'Out');
    expect(await live()).toEqual([]);
    const added = (await wishes()).filter(({ id }) => !before.some((item) => item.id === id));
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ cropId: 'lettuce', seasonYear: 2027, succession: true });
    expect(added[0]).not.toHaveProperty('start');
  });

  it('takes one that was missed along to the season that it is planned for again', async () => {
    const item = await list(leek, { start: april });
    const { all } = await plant(leek, { start: april }, item);
    const late = grown(await stored(all[0] as Grown), '2028-01-05');
    const next = nextTime(late, bed, [late]);
    await planAgain(next, late, { items: [item], plantings: [late] }, 'Again');
    await takeOut([grown(await stored(late), '2028-01-05')], item, bed, 'Out');
    expect(await listed(item)).toMatchObject({ seasonYear: 2028 });
    expect(await listed(item)).not.toHaveProperty('start');
  });

  it('leaves the list alone when only the sowings to come are dropped', async () => {
    const item = await list(lettuce);
    const { all } = await plant(lettuce, { repeat: { everyDays: 14, times: 3 } }, item);
    const historyId = await removePlantings(all.slice(1), 'Two dropped', undefined, sketch);
    expect((await live()).map(({ id }) => id)).toEqual([all[0]?.row.id]);
    expect(await listed(item)).toBeDefined();
    await repo.undo({ historyId: historyId as number });
    expect(await live()).toHaveLength(3);
  });

  it('takes the crop off the list as well when it is dropped', async () => {
    const item = await list(leek);
    const { all } = await plant(leek, {}, item);
    const historyId = await removePlantings(all, 'Drop', item);
    expect(await live()).toEqual([]);
    expect(await listed(item)).toBeUndefined();
    await repo.undo({ historyId: historyId as number });
    expect(await live()).toHaveLength(1);
    expect(await listed(item)).toBeDefined();
  });
});

describe('the steps of the sketch', () => {
  it('have an undo of their own, which leaves everything else alone', async () => {
    const item = await list(leek);
    await plant(garlic);
    const place = placeIn(otherBed, [], growing(today));
    const choice = { crop: leek, variety: undefined };
    const proposal = propose(choice, usualWish(choice, place, {}), place);
    const there = { proposal, bed: otherBed, variety: {}, asked: {} };
    await savePlantings({ ...there, growItemId: item.id }, 'Leeks planned in Bed 2', sketch);
    const leeks = async () => (await live()).filter(({ cropId }) => cropId === 'leek');
    const [planned] = await leeks();
    await replan([grown(planned)], { ...there, bed }, 'Leeks moved to Bed 1', sketch);
    expect((await leeks()).map(({ bedId }) => bedId)).toEqual([bed.id]);
    // Something that is done in between, elsewhere in the app, is not a step of the sketch.
    await setNotes(grown((await live())[0]), 'Hardneck', 'Notes');
    expect(await repo.undo(sketch)).toMatchObject({ ok: true, label: 'Leeks moved to Bed 1' });
    expect((await leeks()).map(({ bedId }) => bedId)).toEqual([otherBed.id]);
    expect(await repo.undo(sketch)).toMatchObject({ ok: true, label: 'Leeks planned in Bed 2' });
    expect(await leeks()).toEqual([]);
    expect((await live()).map(({ notes }) => notes)).toEqual(['Hardneck']);
    expect(await repo.redo(sketch)).toMatchObject({ ok: true, label: 'Leeks planned in Bed 2' });
    expect((await leeks()).map(({ bedId }) => bedId)).toEqual([otherBed.id]);
  });

  it('put a crop on the list, and take it off again', async () => {
    const before = (await wishes()).length;
    const wish = { plotId: bed.plotId, cropId: 'garlic', seasonYear: 2030, varietyId: undefined };
    await listCrop(wish, 'Garlic on your grow list', sketch);
    const added = (await wishes()).find(({ seasonYear }) => seasonYear === 2030);
    expect(added).toMatchObject({ cropId: 'garlic', plotId: bed.plotId });
    await unlistCrop(added as GrowItem, 'Garlic off your grow list', sketch);
    expect(await wishes()).toHaveLength(before);
    expect(await repo.undo(sketch)).toMatchObject({ label: 'Garlic off your grow list' });
    expect(await repo.undo(sketch)).toMatchObject({ label: 'Garlic on your grow list' });
    expect(await wishes()).toHaveLength(before);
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
    // By then the crop is on the list for that season, with a time of its own.
    const wanted = await list(leek, {
      seasonYear: 2028,
      start: { from: '2028-03-01', to: '2028-03-31' },
    });
    const next = nextTime(late, bed, [late]);
    await planAgain(next, late, { items: [wanted], plantings: [late] }, 'Again');
    const again = grown(await stored(one), '2028-01-05');
    expect(again.expectation.lapsed).toBe(false);
    expect(again.row).toMatchObject({
      seasonYear: one.row.seasonYear + 1,
      growItemId: wanted.id,
    });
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

  it('notes what holds it up from now on', async () => {
    const { all } = await plant(runnerBean);
    const [one] = all as [Grown];
    await setSupport(one, 'net', 'Net');
    expect((await stored(one)).support).toBe('net');
    const historyId = await setSupport(one, undefined, 'The usual one');
    expect(await stored(one)).not.toHaveProperty('support');
    await repo.undo({ historyId: historyId as number });
    expect((await stored(one)).support).toBe('net');
  });

  it('notes that it failed, that a guess is right, and what the user writes', async () => {
    const { all } = await plant(leek);
    const [one] = all as [Grown];
    const subject = ({ row, crop }: Grown) => ({ id: row.id, crop });
    await repo.update('plantings', one.row.id, { needsConfirm: true });
    await confirmPlanting(one, 'Right');
    await fail('Failed', subject(one), { date: '2027-04-10', isRough: true }, { cause: 'pest' });
    await setNotes(one, '  Slugs again. ', 'Note');
    expect(await stored(one)).toMatchObject({
      failed: true,
      failedWhy: { cause: 'pest' },
      actual: { clear: '2027-04-10' },
      about: { clear: '2027-04-10' },
      notes: 'Slugs again.',
    });
    expect(await stored(one)).not.toHaveProperty('needsConfirm');
    await takeBack('Not failed', subject(one));
    await setNotes(one, ' ', 'Note');
    for (const gone of ['failed', 'failedWhy', 'about']) {
      expect(await stored(one)).not.toHaveProperty(gone);
    }
    expect((await stored(one)).actual).toEqual({});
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
