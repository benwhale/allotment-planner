import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import type { RecordOf, RecordTable } from '@/db';
import { referenceFrost } from '@/domain/schedule';
import { type Packet, packetsIn } from '@/domain/seeds';
import { aBed, aPlot, testDb } from '@/test/db';
import {
  addPhotos,
  dismiss,
  removePacket,
  saveAmount,
  saveCount,
  saveLeft,
  savePacket,
  saveTested,
} from './writes';

const today = '2027-04-10';

async function setUp() {
  const on = testDb();
  const rows = async <T extends RecordTable>(table: T) =>
    (await on.db.table<RecordOf<T>, string>(table).toArray()).filter((r) => r.deletedAt === null);
  const leeks = { cropId: 'leek', varietyName: 'Musselburgh', unit: 'seeds', count: 40 } as const;
  const { packetId, historyId } = await savePacket('Add', { packet: leeks }, undefined, on);
  const packet = async () => {
    const row = (await rows('seedPackets')).find(({ id }) => id === packetId);
    if (!row) throw new Error('No packet');
    return row;
  };
  const undo = (step: number | null) => on.repo.undo({ historyId: step ?? -1 });
  return { on, rows, packet, packetId, historyId, undo };
}

describe('a packet', () => {
  it('is added and changed in a step each, and Undo takes back either', async () => {
    const { on, rows, packet, packetId, historyId, undo } = await setUp();
    const before = await packet();
    const changed = { cropId: 'leek', varietyName: 'Porbella', unit: 'seeds' } as const;
    const step = await savePacket(
      'Change',
      { packet: { ...changed, count: undefined } },
      before,
      on,
    );
    expect(step.packetId).toBe(packetId);
    expect(await packet()).toMatchObject(changed);
    expect(await packet()).not.toHaveProperty('count');
    expect(await undo(step.historyId)).toMatchObject({ ok: true });
    expect(await packet()).toMatchObject({ varietyName: before.varietyName, count: 40 });
    expect(await undo(historyId)).toMatchObject({ ok: true });
    expect(await rows('seedPackets')).toEqual([]);
  });

  it('keeps its photos, lets go of one that is taken away, and takes them along', async () => {
    const { on, rows, packet, undo } = await setUp();
    const aPhoto = () => ({ jpeg: new ArrayBuffer(1), width: 3, height: 4, takenAt: 0 });
    const shown = async () => (await rows('photos')).map(({ id }) => id).sort();
    await addPhotos('Front', await packet(), [aPhoto()], on);
    await addPhotos('Back', await packet(), [aPhoto()], on);
    const [front = '', back = ''] = (await packet()).photoIds ?? [];
    expect(await shown()).toEqual([front, back].sort());

    // What says nothing about the photos leaves them.
    await saveAmount('Some', await packet(), 'some', today, on);
    expect((await packet()).photoIds).toEqual([front, back]);

    const { cropId, varietyName } = await packet();
    const photos = [{ id: back }, { key: 'new', photo: aPhoto() }];
    const form = { packet: { cropId, varietyName }, photos, hadPhotos: [front, back] };
    // One that came in while the form was open is not in it, and stays.
    await addPhotos('Late', await packet(), [aPhoto()], on);
    const late = (await packet()).photoIds?.[2];
    await savePacket('Change', form, await packet(), on);
    const kept = (await packet()).photoIds ?? [];
    expect(kept).toEqual([back, expect.any(String), late]);
    expect(await shown()).toEqual([...kept].sort());

    const step = await removePacket('Remove', await packet(), on);
    expect(await shown()).toEqual([]);
    await undo(step);
    expect((await packet()).photoIds).toEqual(kept);
    expect(await shown()).toEqual([...kept].sort());
  });

  it('is used up on a day, and not any more once some of it is found', async () => {
    const { on, packet } = await setUp();
    await saveAmount('Empty', await packet(), 'empty', today, on);
    expect(await packet()).toMatchObject({ amount: 'empty', finishedOn: today });
    expect(await packet()).not.toHaveProperty('count');
    await saveAmount('Some', await packet(), 'some', today, on);
    expect(await packet()).toMatchObject({ amount: 'some' });
    expect(await packet()).not.toHaveProperty('finishedOn');
  });

  it('goes down by the number when it was counted, and Undo puts the number back', async () => {
    const { on, packet, undo } = await setUp();
    await saveCount('Fewer', await packet(), 32, on);
    expect(await packet()).toMatchObject({ count: 32 });
    const step = await saveAmount('None left', await packet(), 'empty', today, on);
    expect(await packet()).not.toHaveProperty('count');
    expect(await undo(step)).toMatchObject({ ok: true });
    expect(await packet()).toMatchObject({ count: 32 });
  });

  it('is found fine on a day, and can be removed', async () => {
    const { on, rows, packet, undo } = await setUp();
    await saveTested('Fine', await packet(), today, on);
    expect(await packet()).toMatchObject({ testedOn: today, count: 40 });
    const step = await removePacket('Remove', await packet(), on);
    expect(await rows('seedPackets')).toEqual([]);
    expect(await undo(step)).toMatchObject({ ok: true });
    expect(await rows('seedPackets')).toHaveLength(1);
  });
});

describe('how much is left after a sowing', () => {
  /** Leeks that were sown without a word about the packet, and what the question knows of them. */
  async function sown() {
    const box = await setUp();
    const { repo } = box.on;
    const { result: plot } = await repo.add('plots', aPlot());
    const { result: bed } = await repo.add('beds', aBed(plot.id));
    const { result: planting } = await repo.add('plantings', {
      plotId: plot.id,
      bedId: bed.id,
      cropId: 'leek',
      methodId: 'direct-sow',
      layout: 'rows',
      seasonYear: 2027,
      plan: {},
      actual: { sowDirect: today },
      seed: 1,
    });
    const [packet] = packetsIn({
      packets: [await box.packet()],
      crops: builtInCatalogue.crop,
      frost: referenceFrost(2027),
      today,
    });
    const leeks = async () => (await box.rows('plantings'))[0];
    return { ...box, leeks, used: { packet: packet as Packet, plantings: [planting] } };
  }

  it('is noted together with where they are from, in one step', async () => {
    const { on, packet, leeks, used, undo } = await sown();
    const step = await saveLeft('12 left', used, 12, today, on);
    expect(await packet()).toMatchObject({ count: 12 });
    expect(await leeks()).toMatchObject({
      seedPacketId: used.packet.packet.id,
      varietyId: 'musselburgh',
      varietyName: 'Musselburgh',
    });
    expect(await undo(step)).toMatchObject({ ok: true });
    expect(await packet()).toMatchObject({ count: 40 });
    expect(await leeks()).not.toHaveProperty('seedPacketId');
    expect(await leeks()).not.toHaveProperty('varietyName');
  });

  it('is noted by eye too, and when the planting has gone since', async () => {
    const { on, packet, rows, used } = await sown();
    await on.repo.remove('plantings', used.plantings[0]?.id ?? '');
    await saveLeft('Used up', used, 'empty', today, on);
    expect(await packet()).toMatchObject({ amount: 'empty', finishedOn: today });
    expect(await rows('plantings')).toEqual([]);
  });
});

it('puts a line away once, whatever was decided about it before', async () => {
  const { on, rows, undo } = await setUp();
  const key = 'seed:leek:2027';
  const step = await dismiss('Off the list', key, [], on);
  expect(await rows('taskStates')).toMatchObject([{ taskKey: key, state: 'dismissed' }]);
  await undo(step);
  expect(await rows('taskStates')).toEqual([]);

  await on.repo.add('taskStates', { taskKey: key, state: 'snoozed', until: '2027-05-01' });
  await dismiss('Off the list', key, await rows('taskStates'), on);
  const [row, ...others] = await rows('taskStates');
  expect(others).toEqual([]);
  expect(row).toMatchObject({ state: 'dismissed' });
  expect(row).not.toHaveProperty('until');
});
