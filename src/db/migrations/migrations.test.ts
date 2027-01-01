import Dexie from 'dexie';
import { expect, it, onTestFinished } from 'vitest';
import { BedSchema, ColdReadingSchema, PlantingSchema, SeedPacketSchema } from '../../domain/types';
import { aBed } from '../../test/db';
import { createDb, databaseName, recordTables } from '../schema';
import { type Migration, migrations } from '.';
import { earlierPlaces } from './017-earlier-places';

it('numbers versions 1, 2, 3 …', () => {
  expect(migrations.map((m) => m.version)).toEqual(migrations.map((_, i) => i + 1));
});

it('opens with a table for every kind of record', async () => {
  const db = createDb('migrations-open');
  onTestFinished(() => db.delete());
  await db.open();
  const names = db.tables.map((t) => t.name);
  expect(names).toEqual(expect.arrayContaining(recordTables));
  expect(names).toEqual(
    expect.arrayContaining(['weatherDays', 'climateStats', 'settings', 'editHistory']),
  );
});

it('upgrades stored rows with upgradeRow and drops the old undo history', async () => {
  const name = 'migrations-upgrade';
  onTestFinished(() => Dexie.delete(name));
  const old = createDb(name);
  const meta = { id: 'a', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
  await old.beds.put({ ...aBed('plot'), ...meta });
  await old.editHistory.add({
    at: 0,
    label: 'x',
    scope: 'x',
    undoneSeq: null,
    before: [],
    after: [],
  });
  old.close();

  const next: Migration = {
    version: migrations.length + 1,
    stores: { beds: 'id, plotId, name, updatedAt' },
    upgradeRow: (table, row) => (table === 'beds' ? { ...row, name: `${row.name}!` } : row),
  };
  const upgraded = createDb(name, [...migrations, next]);
  expect(await upgraded.beds.where('name').equals('Bed 1!').count()).toBe(1);
  expect(await upgraded.editHistory.count()).toBe(0);
  upgraded.close();
});

it('lets a device skip versions, including one before a table existed', async () => {
  const name = 'migrations-skip';
  onTestFinished(() => Dexie.delete(name));
  const { observations: _, ...older } = migrations[0]?.stores ?? {};
  const first: Migration = { version: 1, stores: older };
  const old = createDb(name, [first]);
  const meta = { id: 'a', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
  await old.beds.put({ ...aBed('plot'), ...meta });
  old.close();

  const upgraded = createDb(name, [
    first,
    { version: 2, stores: {}, upgradeRow: (_table, row) => ({ ...row, name: 'Two' }) },
    { version: 3, stores: { observations: 'id, date' } },
  ]);
  expect((await upgraded.beds.get('a'))?.name).toBe('Two');
  expect(await upgraded.observations.count()).toBe(0);
  upgraded.close();
});

it('opens the database of a device that stopped at any earlier version', async () => {
  const name = 'migrations-each';
  onTestFinished(() => Dexie.delete(name));
  for (const { version } of migrations) {
    const old = createDb(name, migrations.slice(0, version));
    const meta = { id: 'a', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
    await old.beds.put({ ...aBed('plot'), ...meta });
    old.close();
    const now = createDb(name);
    expect(await now.beds.get('a'), `from version ${version}`).toMatchObject(aBed('plot'));
    now.close();
    await Dexie.delete(name);
  }
});

it('gives previews their own database', () => {
  expect(databaseName()).toBe('allotment');
  expect(databaseName('pr-12')).toBe('allotment-pr-12');
});

it('adds the tables for sync and leaves the records and their undo history alone', async () => {
  const name = 'migrations-sync';
  onTestFinished(() => Dexie.delete(name));
  const old = createDb(
    name,
    migrations.filter((m) => m.version < 12),
  );
  const bed = { ...aBed('plot'), id: 'a', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
  await old.beds.put(bed);
  await old.editHistory.add({
    at: 0,
    label: 'x',
    scope: 'x',
    undoneSeq: null,
    before: [],
    after: [],
  });
  old.close();

  const db = createDb(name);
  expect(await db.beds.toArray()).toEqual([bed]);
  expect(await db.editHistory.count()).toBe(1);
  expect(await db.syncBase.count()).toBe(0);
  expect(await db.syncClashes.count()).toBe(0);
  db.close();
});

it('keeps the plantings of a device from before rough dates and causes', async () => {
  const name = 'migrations-honest';
  onTestFinished(() => Dexie.delete(name));
  const old = createDb(
    name,
    migrations.filter((m) => m.version < 13),
  );
  const row = {
    ...{ id: 'a', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 },
    ...{ plotId: 'plot', bedId: 'bed', cropId: 'tomato', methodId: 'indoor-sow', layout: 'rows' },
    ...{ seasonYear: 2026, plan: {}, actual: { clear: '2026-07-14' }, failed: true, seed: 1 },
  };
  await old.table('plantings').put(row);
  old.close();

  const db = createDb(name);
  const kept = await db.plantings.get('a');
  expect(kept).toEqual(row);
  const now = { ...kept, about: { clear: '2026-07-14' }, failedWhy: { cause: 'disease' } };
  expect(PlantingSchema.parse(now)).toEqual(now);
  db.close();
});

it('keeps the beds of a device from before no-dig was said', async () => {
  const name = 'migrations-no-dig';
  onTestFinished(() => Dexie.delete(name));
  const old = createDb(
    name,
    migrations.filter((m) => m.version < 14),
  );
  const meta = { id: 'a', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
  const row = { ...aBed('plot'), ...meta };
  await old.table('beds').put(row);
  old.close();

  const db = createDb(name);
  const kept = await db.beds.get('a');
  expect(kept).toEqual(row);
  const now = { ...kept, noDig: false };
  expect(BedSchema.parse(now)).toEqual(now);
  db.close();
});

it('keeps the seed packets of a device from before they had photos', async () => {
  const name = 'migrations-packet-photos';
  onTestFinished(() => Dexie.delete(name));
  const old = createDb(
    name,
    migrations.filter((m) => m.version < 15),
  );
  const meta = { id: 'a', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
  const row = { ...meta, cropId: 'leek', varietyName: 'Musselburgh', packedYear: 2026 };
  await old.table('seedPackets').put(row);
  old.close();

  const db = createDb(name);
  const kept = await db.seedPackets.get('a');
  expect(kept).toEqual(row);
  const now = { ...kept, photoIds: ['b'] };
  expect(SeedPacketSchema.parse(now)).toEqual(now);
  db.close();
});

it('adds a table for thermometer readings and leaves the rain gauge alone', async () => {
  const name = 'migrations-cold';
  onTestFinished(() => Dexie.delete(name));
  const old = createDb(
    name,
    migrations.filter((m) => m.version < 16),
  );
  const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
  const rain = { id: 'a', ...meta, plotId: 'plot', date: '2026-12-01', mm: 4 };
  await old.rainReadings.put(rain);
  old.close();

  const db = createDb(name);
  expect(await db.rainReadings.toArray()).toEqual([rain]);
  const cold = { ...meta, id: 'b', plotId: 'plot', date: '2026-12-08', since: '2026-12-01' };
  await db.coldReadings.put({ ...cold, minC: -3.5, areaMinC: -1 });
  const [kept] = await db.coldReadings.where({ plotId: 'plot' }).toArray();
  expect(ColdReadingSchema.parse(kept)).toEqual({ ...cold, minC: -3.5, areaMinC: -1 });
  const backwards = { ...kept, since: '2026-12-08' };
  expect(ColdReadingSchema.safeParse(backwards).success).toBe(false);
  db.close();
});

it('keeps the beds of a device from before beds had earlier places', async () => {
  const name = 'migrations-earlier-places';
  onTestFinished(() => Dexie.delete(name));
  const old = createDb(
    name,
    migrations.filter((m) => m !== earlierPlaces),
  );
  const meta = { id: 'a', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
  const row = { ...aBed('plot'), ...meta };
  await old.table('beds').put(row);
  old.close();

  const db = createDb(name);
  const kept = await db.beds.get('a');
  expect(kept).toEqual(row);
  const place = { until: '2026-07-01', shape: row.shape, corner: { x: 0, y: 0 } };
  const now = { ...kept, earlier: [place] };
  expect(BedSchema.parse(now)).toEqual(now);
  db.close();
});

it('keeps the plantings of a device from before harvests were shifted', async () => {
  const name = 'migrations-shifted';
  onTestFinished(() => Dexie.delete(name));
  const old = createDb(
    name,
    migrations.filter((m) => m.version < 18),
  );
  const row = {
    ...{ id: 'a', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 },
    ...{ plotId: 'plot', bedId: 'bed', cropId: 'radish', methodId: 'direct-sow', layout: 'rows' },
    ...{ seasonYear: 2027, plan: {}, actual: {}, seed: 1 },
    pinned: [{ stage: 'clear', sooner: 0 }],
  };
  await old.table('plantings').put(row);
  old.close();

  const db = createDb(name);
  const kept = await db.plantings.get('a');
  expect(kept).toEqual(row);
  const now = { ...kept, pinned: [{ stage: 'firstHarvest', sooner: 0, shiftDays: -9 }] };
  expect(PlantingSchema.parse(now)).toEqual(now);
  db.close();
});
