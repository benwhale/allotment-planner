import { describe, expect, it } from 'vitest';
import type { RecordOf, RecordTable } from '@/db';
import { testDb } from '@/test/db';
import { dismiss, removePacket, saveAmount, saveCount, savePacket, saveTested } from './writes';

const today = '2027-04-10';

async function setUp() {
  const on = testDb();
  const rows = async <T extends RecordTable>(table: T) =>
    (await on.db.table<RecordOf<T>, string>(table).toArray()).filter((r) => r.deletedAt === null);
  const leeks = { cropId: 'leek', varietyName: 'Musselburgh', unit: 'seeds', count: 40 } as const;
  const { packetId, historyId } = await savePacket('Add', leeks, undefined, on);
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
    const step = await savePacket('Change', { ...changed, count: undefined }, packetId, on);
    expect(step.packetId).toBe(packetId);
    expect(await packet()).toMatchObject(changed);
    expect(await packet()).not.toHaveProperty('count');
    expect(await undo(step.historyId)).toMatchObject({ ok: true });
    expect(await packet()).toMatchObject({ varietyName: before.varietyName, count: 40 });
    expect(await undo(historyId)).toMatchObject({ ok: true });
    expect(await rows('seedPackets')).toEqual([]);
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
