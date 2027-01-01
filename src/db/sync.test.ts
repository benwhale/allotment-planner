import { describe, expect, it } from 'vitest';
import type { Planting } from '../domain/types';
import { aBed, aPlot, testDb } from '../test/db';
import { exportBackup, readBackup } from './export';
import { type RecordTable, recordTables } from './schema';
import { NewerVersionError, readSynced, type SyncRecord } from './sync';

type Device = ReturnType<typeof testDb>;

/** What the service does: one number per version, and a change only to the version that it names. */
function aService() {
  const held = new Map<string, SyncRecord>();
  let seq = 0;
  const cursors = new Map<Device, number>();
  const keyOf = ({ table, row }: SyncRecord) => `${table}:${row.id}`;

  const pull = async (d: Device) => {
    const since = cursors.get(d) ?? 0;
    await d.repo.sync.receive(structuredClone([...held.values()].filter((r) => r.seq > since)));
    cursors.set(d, seq);
  };
  const sync = async (d: Device) => {
    await pull(d);
    const changes = await d.repo.sync.pending();
    if (changes.length === 0) return 0;
    seq += 1;
    const done = changes.map((r) => {
      if ((held.get(keyOf(r))?.seq ?? 0) !== r.seq) throw new Error('out of step');
      return structuredClone({ ...r, seq });
    });
    for (const r of done) held.set(keyOf(r), r);
    await d.repo.sync.shared(done);
    cursors.set(d, seq);
    return done.length;
  };
  return {
    sync,
    join: async (d: Device) => {
      await d.repo.sync.adopt(structuredClone([...held.values()]));
      cursors.set(d, seq);
    },
  };
}

async function contents({ db }: Device) {
  const all: Record<string, unknown[]> = {};
  for (const table of recordTables) all[table] = await db.table(table).orderBy('id').toArray();
  return all;
}

const aCrop = (plotId: string, bedId: string, over: Partial<Planting> = {}) => ({
  plotId,
  bedId,
  cropId: 'leek',
  methodId: 'direct-sow' as const,
  region: { type: 'rect' as const, x: 100, y: 0, w: 50, h: 100 },
  layout: 'rows' as const,
  seasonYear: 2027,
  plan: {},
  actual: {},
  seed: 1,
  ...over,
});

/** A phone and a PC with the same plot, one bed and one crop in it. */
async function twoDevices() {
  const [phone, pc] = [testDb(), testDb()];
  const service = aService();
  const { result: plot } = await phone.repo.add('plots', aPlot());
  const { result: bed } = await phone.repo.add('beds', aBed(plot.id));
  const { result: crop } = await phone.repo.add('plantings', aCrop(plot.id, bed.id));
  for (const { repo } of [phone, pc]) {
    await repo.setSetting('sync', { code: 'x', cursor: '', lastSyncedAt: null });
  }
  await service.sync(phone);
  await service.join(pc);
  const tick = (ms = 1000) => {
    phone.clock.now += ms;
    pc.clock.now += ms;
  };
  tick();
  /** Until neither has anything to say, after which both must hold the same. */
  const settle = async () => {
    await service.sync(phone);
    await service.sync(pc);
    await service.sync(phone);
    expect(await service.sync(pc)).toBe(0);
    expect(await service.sync(phone)).toBe(0);
    expect(await contents(pc)).toEqual(await contents(phone));
  };
  return { phone, pc, plot, bed, crop, tick, settle, service };
}

const live = async (d: Device, table: RecordTable) =>
  (await d.db.table(table).toArray()).filter((r) => r.deletedAt === null);

describe('two devices', () => {
  it('start the same, with nothing left to send', async () => {
    const { settle, pc } = await twoDevices();
    await settle();
    expect(await live(pc, 'plots')).toHaveLength(1);
  });

  it('keep what each of them logged', async () => {
    const { phone, pc, bed, settle } = await twoDevices();
    await phone.repo.add('notes', { date: '2027-04-10', text: 'Phone', bedId: bed.id });
    await pc.repo.add('notes', { date: '2027-04-10', text: 'PC', bedId: bed.id });
    await settle();
    expect((await live(phone, 'notes')).map((n) => n.text).sort()).toEqual(['PC', 'Phone']);
  });

  it.each(['phone', 'pc'] as const)(
    'keep an edited crop with a bed that stays, with the %s first',
    async (first) => {
      const { phone, pc, bed, crop, tick, settle, service } = await twoDevices();
      await phone.repo.update('plantings', crop.id, { notes: 'Mine' });
      tick(10_000);
      await pc.repo.remove('beds', bed.id);
      tick(10_000);
      await phone.repo.update('beds', bed.id, { name: 'Wanted' });
      if (first === 'pc') await service.sync(pc);
      await settle();
      expect((await pc.db.beds.get(bed.id))?.deletedAt).toBeNull();
      expect(await pc.db.plantings.get(crop.id)).toMatchObject({ deletedAt: null, notes: 'Mine' });
    },
  );

  it.each(['phone', 'pc'] as const)(
    'keep a crop that moved out of a bed before it was deleted and wanted again, with the %s first',
    async (first) => {
      const { phone, pc, plot, bed, crop, tick, settle, service } = await twoDevices();
      const { result: other } = await phone.repo.add('beds', aBed(plot.id, { name: 'Other' }));
      await settle();
      await phone.repo.update('plantings', crop.id, { bedId: other.id });
      tick(10_000);
      await pc.repo.remove('beds', bed.id);
      tick(10_000);
      await phone.repo.update('beds', bed.id, { name: 'Wanted' });
      if (first === 'pc') await service.sync(pc);
      await settle();
      expect(await pc.db.plantings.get(crop.id)).toMatchObject({
        deletedAt: null,
        bedId: other.id,
      });
    },
  );

  it.each(['phone', 'pc'] as const)(
    'keep what was changed in a crop before its bed went, with the %s first',
    async (first) => {
      const { phone, pc, bed, crop, tick, settle, service } = await twoDevices();
      await pc.repo.update('plantings', crop.id, { notes: 'From the PC' });
      await pc.repo.remove('beds', bed.id);
      tick(10_000);
      await phone.repo.update('beds', bed.id, { name: 'Wanted' });
      if (first === 'pc') await service.sync(pc);
      await settle();
      expect(await phone.db.plantings.get(crop.id)).toMatchObject({
        deletedAt: null,
        notes: 'From the PC',
      });
    },
  );

  it.each([
    ['another field of the crop', 'phone'],
    ['another field of the crop', 'pc'],
    ['the corner of the bed', 'phone'],
    ['the corner of the bed', 'pc'],
  ] as const)(
    'keep a note from before the bed went when the other changed %s, with the %s first',
    async (what, first) => {
      const { phone, pc, bed, crop, tick, settle, service } = await twoDevices();
      await pc.repo.update('plantings', crop.id, { notes: 'From the PC' });
      await pc.repo.remove('beds', bed.id);
      tick(10_000);
      const shape = { type: 'rect' as const, x: -100, y: 0, w: 400, h: 120 };
      await phone.repo.update('beds', bed.id, { name: 'Wanted' });
      if (what === 'the corner of the bed') await phone.repo.update('beds', bed.id, { shape });
      else await phone.repo.update('plantings', crop.id, { varietyName: 'From the phone' });
      if (first === 'pc') await service.sync(pc);
      await settle();
      expect(await phone.db.plantings.get(crop.id)).toMatchObject({
        deletedAt: null,
        notes: 'From the PC',
        ...(what === 'the corner of the bed' ? {} : { varietyName: 'From the phone' }),
      });
    },
  );

  it('do not put a crop back into a bed that is gone', async () => {
    const { phone, pc, plot, crop, tick, settle } = await twoDevices();
    const { result: a } = await phone.repo.add('beds', aBed(plot.id, { name: 'A' }));
    const { result: b } = await phone.repo.add('beds', aBed(plot.id, { name: 'B' }));
    await settle();
    await phone.repo.update('plantings', crop.id, { bedId: a.id });
    tick(10_000);
    await pc.repo.update('plantings', crop.id, { bedId: b.id });
    await settle();
    const holder = (await phone.db.syncClashes.count()) > 0 ? phone : pc;
    const [clash] = await holder.db.syncClashes.toArray();
    tick(10_000);
    await holder.repo.remove('beds', a.id);
    await holder.repo.sync.putBack(clash?.id ?? 0);
    expect(await holder.db.plantings.get(crop.id)).toMatchObject({
      deletedAt: null,
      bedId: null,
      needsConfirm: true,
    });
    await settle();
  });

  it('keep different changes to one bed, and set aside what clashes', async () => {
    const { phone, pc, bed, settle, tick } = await twoDevices();
    await phone.repo.update('beds', bed.id, { cover: 'mesh', name: 'Phone' });
    tick();
    await pc.repo.update('beds', bed.id, { soil: 'clay', name: 'PC' });
    await settle();
    expect(await phone.db.beds.get(bed.id)).toMatchObject({
      cover: 'mesh',
      soil: 'clay',
      name: 'PC',
    });
    const clashes = [
      ...(await phone.db.syncClashes.toArray()),
      ...(await pc.db.syncClashes.toArray()),
    ];
    expect(clashes).toHaveLength(1);
    expect(clashes[0]).toMatchObject({ table: 'beds', keys: ['name'], values: { name: 'Phone' } });

    const holder = (await phone.db.syncClashes.count()) ? phone : pc;
    tick();
    await holder.repo.sync.putBack(clashes[0]?.id ?? 0);
    await settle();
    expect(await pc.db.beds.get(bed.id)).toMatchObject({ name: 'Phone', soil: 'clay' });
    expect(await holder.db.syncClashes.count()).toBe(0);
  });

  it('leave a crop where it stands when the other moves the corner of its bed', async () => {
    const { phone, pc, plot, bed, crop, settle } = await twoDevices();
    // The bed grows by 100 cm on its left, so everything in it is 100 cm further from its corner.
    await pc.repo.update('beds', bed.id, {
      shape: { type: 'rect', x: -100, y: 0, w: 400, h: 120 },
    });
    const { result: added } = await phone.repo.add('plantings', aCrop(plot.id, bed.id));
    await phone.repo.update('plantings', crop.id, {
      region: { type: 'rect', x: 120, y: 0, w: 50, h: 100 },
    });
    await settle();
    expect((await pc.db.plantings.get(added.id))?.region).toMatchObject({ x: 200 });
    expect((await pc.db.plantings.get(crop.id))?.region).toMatchObject({ x: 220 });
  });

  it.each([
    ['the phone', (phone: Device, pc: Device) => [phone, pc, phone, pc]],
    ['the PC', (phone: Device, pc: Device) => [pc, phone, pc, phone]],
  ])(
    'agree on where a bed was, and leave a crop from then its ground: %s first',
    async (_, order) => {
      const { phone, pc, service, bed, crop } = await twoDevices();
      for (const { clock } of [phone, pc]) clock.now += 10 * 86_400_000;
      await pc.repo.update('plantings', crop.id, { actual: { clear: '2027-04-15' } });
      // The left 120 cm go, and with them the ground of that crop.
      const shape = { type: 'rect' as const, x: 120, y: 0, w: 180, h: 120 };
      await phone.repo.update('beds', bed.id, { shape });
      await pc.repo.update('beds', bed.id, { notes: 'Stony' });
      for (const device of order(phone, pc)) await service.sync(device);
      expect(await contents(phone)).toEqual(await contents(pc));
      expect(await pc.db.beds.get(bed.id)).toMatchObject({
        shape,
        earlier: [{ until: '2027-04-20', shape: bed.shape, corner: { x: -120, y: 0 } }],
        notes: 'Stony',
      });
      const kept = await pc.db.plantings.get(crop.id);
      // Where it stood, measured from the new corner.
      expect(kept).toMatchObject({ bedId: bed.id, region: { ...crop.region, x: -20 } });
      expect(kept).not.toHaveProperty('needsConfirm');
    },
  );

  it('put back a place that lost, and not as one more move', async () => {
    const { phone, pc, service, bed } = await twoDevices();
    for (const { clock } of [phone, pc]) clock.now += 10 * 86_400_000;
    const to = (x: number) => ({ shape: { type: 'rect' as const, x, y: 0, w: 300, h: 120 } });
    await phone.repo.update('beds', bed.id, to(100));
    pc.clock.now += 1000;
    await pc.repo.update('beds', bed.id, to(200));
    for (const device of [pc, phone]) await service.sync(device);
    phone.clock.now += 3 * 86_400_000;
    const [clash] = await phone.db.syncClashes.toArray();
    await phone.repo.sync.putBack(clash?.id ?? 0);
    const now = await phone.db.beds.get(bed.id);
    expect(now).toMatchObject(to(100));
    expect(now?.earlier).toMatchObject([{ until: '2027-04-20', shape: bed.shape }]);
  });

  it('do so whichever of them syncs first', async () => {
    const { phone, pc, plot, bed, settle, service } = await twoDevices();
    await pc.repo.update('beds', bed.id, {
      shape: { type: 'rect', x: -100, y: 0, w: 400, h: 120 },
    });
    await service.sync(pc);
    const { result: added } = await phone.repo.add('plantings', aCrop(plot.id, bed.id));
    await settle();
    expect((await phone.db.plantings.get(added.id))?.region).toMatchObject({ x: 200 });
  });

  it('leave a new crop without a bed when the other deleted its bed', async () => {
    const { phone, pc, plot, bed, crop, settle } = await twoDevices();
    await pc.repo.remove('beds', bed.id);
    const { result: added } = await phone.repo.add('plantings', aCrop(plot.id, bed.id));
    await settle();
    const row = await pc.db.plantings.get(added.id);
    expect(row).toMatchObject({ bedId: null, needsConfirm: true, deletedAt: null });
    expect(row?.region).toBeUndefined();
    expect((await pc.db.plantings.get(crop.id))?.deletedAt).not.toBeNull();
  });

  it.each(['phone', 'pc'])(
    'keep a bed with its crops when it was changed after the %s deleted it',
    async (by) => {
      const { phone, pc, bed, crop, settle, tick } = await twoDevices();
      const [first, second] = by === 'phone' ? [phone, pc] : [pc, phone];
      await first.repo.remove('beds', bed.id);
      tick();
      await second.repo.update('beds', bed.id, { name: 'Still wanted' });
      await settle();
      expect(await phone.db.beds.get(bed.id)).toMatchObject({
        name: 'Still wanted',
        deletedAt: null,
      });
      expect(await phone.db.plantings.get(crop.id)).toMatchObject({
        bedId: bed.id,
        deletedAt: null,
      });
    },
  );

  it('put back a bed with its crops when its deletion won', async () => {
    const { phone, pc, bed, crop, settle, tick } = await twoDevices();
    await phone.repo.update('beds', bed.id, { name: 'Renamed' });
    tick();
    await pc.repo.remove('beds', bed.id);
    await settle();
    expect((await phone.db.beds.get(bed.id))?.deletedAt).not.toBeNull();
    const holder = (await phone.db.syncClashes.count()) ? phone : pc;
    const [clash] = await holder.db.syncClashes.toArray();
    tick(60_000);
    await holder.repo.sync.putBack(clash?.id ?? 0);
    await settle();
    expect(await pc.db.beds.get(bed.id)).toMatchObject({ name: 'Renamed', deletedAt: null });
    expect(await pc.db.plantings.get(crop.id)).toMatchObject({ bedId: bed.id, deletedAt: null });
  });

  it('have one rain reading for a day, and one answer to a job', async () => {
    const { phone, pc, plot, settle, tick } = await twoDevices();
    const reading = { plotId: plot.id, date: '2027-04-10' };
    await phone.repo.add('rainReadings', { ...reading, mm: 4 });
    await phone.repo.add('taskStates', { taskKey: 'a:sow', state: 'done' });
    tick();
    await pc.repo.add('rainReadings', { ...reading, mm: 5 });
    await pc.repo.add('taskStates', { taskKey: 'a:sow', state: 'dismissed' });
    await settle();
    expect(await live(phone, 'rainReadings')).toMatchObject([{ mm: 5 }]);
    expect(await live(phone, 'taskStates')).toMatchObject([{ state: 'dismissed' }]);
  });

  it('have one thermometer reading for a day', async () => {
    const { phone, pc, plot, settle, tick } = await twoDevices();
    const reading = { plotId: plot.id, date: '2027-04-10', since: '2027-04-03' };
    await phone.repo.add('coldReadings', { ...reading, minC: 1 });
    tick();
    await pc.repo.add('coldReadings', { ...reading, minC: -1 });
    await settle();
    expect(await live(phone, 'coldReadings')).toMatchObject([{ minC: -1 }]);
    expect(await live(pc, 'coldReadings')).toMatchObject([{ minC: -1 }]);
  });

  it('agree on the cover of a bed after each logged one', async () => {
    const { phone, pc, bed, settle, tick } = await twoDevices();
    await phone.repo.update('beds', bed.id, { cover: 'mesh' });
    tick();
    await pc.repo.update('beds', bed.id, { cover: 'fleece' });
    await settle();
    expect(await phone.db.beds.get(bed.id)).toMatchObject({ cover: 'fleece' });
    expect(await live(phone, 'amendments')).toHaveLength(2);
  });

  it('can still undo what they did before the other’s changes came in', async () => {
    const { phone, pc, bed, settle } = await twoDevices();
    const { historyId } = await phone.repo.update('beds', bed.id, { name: 'Phone' });
    await pc.repo.update('beds', bed.id, { soil: 'clay' });
    await settle();
    expect(await phone.repo.undo({ historyId: historyId ?? 0 })).toMatchObject({ ok: true });
    await settle();
    expect(await pc.db.beds.get(bed.id)).toMatchObject({ name: 'Bed 1', soil: 'clay' });
  });

  it('both go back to a restored backup, without what came later', async () => {
    const { phone, pc, bed, plot, settle, tick } = await twoDevices();
    const text = JSON.stringify(await exportBackup(phone.db, phone.clock.now));
    await pc.repo.update('beds', bed.id, { name: 'Later' });
    await pc.repo.add('beds', aBed(plot.id, { name: 'Extra' }));
    await settle();
    tick();
    await phone.repo.importBackup(readBackup(text), 'replace');
    await settle();
    expect((await live(pc, 'beds')).map((b) => b.name)).toEqual(['Bed 1']);
  });

  it('end up the same after many changes at random', async () => {
    const { phone, pc, plot, bed, crop, settle, tick, service } = await twoDevices();
    // A small generator of its own, so that a failure can be repeated.
    let state = 7;
    const random = (n: number) => {
      state = (state * 48271) % 2147483647;
      return state % n;
    };
    for (let i = 0; i < 120; i++) {
      tick(random(3) * 500);
      const d = random(2) ? phone : pc;
      const beds = await live(d, 'beds');
      const crops = await live(d, 'plantings');
      const someBed = beds[random(Math.max(1, beds.length))] ?? null;
      const someCrop = crops[random(Math.max(1, crops.length))] ?? null;
      const act = random(9);
      if (act === 0) await d.repo.add('beds', aBed(plot.id, { name: `B${i}` }));
      if (act === 1 && someBed) await d.repo.add('plantings', aCrop(plot.id, someBed.id));
      if (act === 2 && someBed) await d.repo.update('beds', someBed.id, { name: `R${i}` });
      if (act === 3 && someBed) {
        const x = -10 * random(9);
        const shape = { type: 'rect' as const, x, y: 0, w: 300 - x, h: 120 };
        await d.repo.update('beds', someBed.id, { shape });
      }
      if (act === 4 && someBed && random(3) === 0) await d.repo.remove('beds', someBed.id);
      if (act === 5 && someCrop) await d.repo.remove('plantings', someCrop.id);
      if (act === 6 && someCrop) {
        const region = { type: 'rect' as const, x: random(200), y: 0, w: 50, h: 100 };
        if (someCrop.bedId) await d.repo.update('plantings', someCrop.id, { region });
      }
      if (act === 7 && someBed) {
        await d.repo.update('beds', someBed.id, { cover: random(2) ? 'mesh' : 'open' });
      }
      if (act === 8) await service.sync(d);
      if (i % 30 === 29) await settle();
    }
    await settle();
    expect(bed.id && crop.id).toBeTruthy();
    for (const planting of await live(phone, 'plantings')) {
      if (!planting.bedId) continue;
      expect((await phone.db.beds.get(planting.bedId))?.deletedAt).toBeNull();
    }
  }, 30_000);
});

describe('readSynced', () => {
  it('refuses what a newer app wrote', () => {
    expect(() => readSynced('beds', {}, 9999)).toThrow(NewerVersionError);
  });
  it('refuses a table that does not travel, and a row that does not fit', () => {
    expect(() => readSynced('photos', {}, 1)).toThrow();
    expect(() => readSynced('beds', { id: 'x' }, 1)).toThrow();
  });
});
