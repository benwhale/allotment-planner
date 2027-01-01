import { describe, expect, it } from 'vitest';
import { aBed, aPlot, testDb } from '../test/db';
import { exportBackup, ImportError, readBackup } from './export';
import { type Migration, migrations } from './migrations';
import { type AllotmentDb, recordTables } from './schema';
import { seedIfEmpty } from './seed';

async function everything(db: AllotmentDb) {
  const rows: Record<string, unknown[]> = {};
  for (const table of recordTables) rows[table] = await db.table(table).orderBy('id').toArray();
  return rows;
}

async function usedDb() {
  const t = testDb();
  await seedIfEmpty(t.db, t.repo);
  const [first, second] = await t.db.beds.orderBy('id').toArray();
  if (!first || !second) throw new Error('No beds');
  await t.repo.update('beds', first.id, { cover: 'mesh' });
  await t.repo.remove('beds', second.id);
  return t;
}

const problem = (text: string, steps?: readonly Migration[]) => {
  try {
    readBackup(text, steps);
  } catch (e) {
    return e instanceof ImportError ? e.problem : e;
  }
  return 'accepted';
};

describe('backup', () => {
  it('restores a fresh profile exactly', async () => {
    const source = await usedDb();
    const text = JSON.stringify(await exportBackup(source.db, source.clock.now));
    const fresh = testDb();
    await fresh.repo.importBackup(readBackup(text), 'replace');
    expect(await everything(fresh.db)).toEqual(await everything(source.db));
  });

  it('replaces what a seeded profile already had', async () => {
    const source = await usedDb();
    const text = JSON.stringify(await exportBackup(source.db, source.clock.now));
    const other = testDb();
    await seedIfEmpty(other.db, other.repo);
    await other.repo.importBackup(readBackup(text), 'replace');
    expect(await everything(other.db)).toEqual(await everything(source.db));
    expect(await other.db.editHistory.count()).toBe(0);
  });

  it('merges by keeping the newer version of each row', async () => {
    const a = testDb();
    const { result: plot } = await a.repo.add('plots', aPlot());
    const { result: bed } = await a.repo.add('beds', aBed(plot.id));
    const text = JSON.stringify(await exportBackup(a.db, a.clock.now));
    a.clock.now += 1000;
    await a.repo.update('beds', bed.id, { name: 'Newer here' });
    const { result: extra } = await a.repo.add('beds', aBed(plot.id, { name: 'Only here' }));
    await a.repo.importBackup(readBackup(text), 'merge');
    expect((await a.db.beds.get(bed.id))?.name).toBe('Newer here');
    expect(await a.db.beds.get(extra.id)).toBeDefined();
  });

  it('settles cover after a merge that takes only one side of it', async () => {
    const a = testDb();
    const { result: plot } = await a.repo.add('plots', aPlot());
    const { result: bed } = await a.repo.add('beds', aBed(plot.id));
    const b = testDb();
    const share = async () => JSON.stringify(await exportBackup(a.db, a.clock.now));
    await b.repo.importBackup(readBackup(await share()), 'replace');
    a.clock.now += 1000;
    await a.repo.update('beds', bed.id, { cover: 'cloche' });
    b.clock.now += 2000;
    await b.repo.update('beds', bed.id, { name: 'Renamed later' });
    await b.repo.importBackup(readBackup(await share()), 'merge');
    expect(await b.db.beds.get(bed.id)).toMatchObject({ name: 'Renamed later', cover: 'cloche' });
  });

  it('counts live rows for the confirmation', async () => {
    const { db, clock } = await usedDb();
    const { counts } = readBackup(JSON.stringify(await exportBackup(db, clock.now)));
    expect(counts.beds).toBe((await db.beds.count()) - 1);
  });

  it('leaves the location out of storage in demo mode', async () => {
    const source = testDb();
    const location = { lat: 1.5, lon: 2.5, timezone: 'Europe/London' };
    await source.repo.add('plots', aPlot({ location }));
    const text = JSON.stringify(await exportBackup(source.db, 0));
    const demo = testDb({ locationInMemoryOnly: true });
    await demo.repo.importBackup(readBackup(text), 'replace');
    const [plot] = await demo.db.plots.toArray();
    expect(plot).not.toHaveProperty('location');
    expect(plot && demo.repo.withLocation(plot).location).toEqual(location);
  });

  it('refuses files that are not sound, before writing anything', async () => {
    const { db } = await usedDb();
    const good = await exportBackup(db, 0);
    expect(problem('hello')).toBe('not-a-backup');
    expect(problem('{"app":"something-else"}')).toBe('not-a-backup');
    expect(problem(JSON.stringify({ ...good, schemaVersion: 999 }))).toBe('newer-version');
    expect(problem(JSON.stringify({ ...good, tables: {} }))).toBe('damaged');
    const [bed] = good.tables.beds ?? [];
    const withBeds = (beds: unknown[]) =>
      JSON.stringify({ ...good, tables: { ...good.tables, beds } });
    expect(problem(withBeds([{ ...bed, soil: 'cheese' }]))).toBe('damaged');
    expect(problem(withBeds([bed, bed]))).toBe('damaged');
    expect(problem(JSON.stringify({ ...good, tables: { ...good.tables, moles: [] } }))).toBe(
      'damaged',
    );
  });

  it('reads a backup from before pinned dates, and tells an older app that one with them is newer', async () => {
    const { db, repo } = testDb();
    const { result: plot } = await repo.add('plots', aPlot());
    const { result: planting } = await repo.add('plantings', {
      plotId: plot.id,
      bedId: null,
      cropId: 'leek',
      methodId: 'indoor-sow',
      layout: 'rows',
      seasonYear: 2027,
      plan: {
        sowIndoors: { from: '2027-03-01', to: '2027-03-14' },
        plantOut: { from: '2027-05-10', to: '2027-05-24' },
      },
      pinned: [{ stage: 'plantOut', sooner: 0 }],
      actual: {},
      seed: 1,
    });
    const backup = await exportBackup(db, 0);
    expect(readBackup(JSON.stringify(backup)).rows.plantings).toEqual([planting]);
    const before = migrations.slice(0, 1);
    expect(problem(JSON.stringify(backup), before)).toBe('newer-version');
    const { pinned: _, ...older } = planting;
    const old = { ...backup, schemaVersion: 1, tables: { ...backup.tables, plantings: [older] } };
    expect(readBackup(JSON.stringify(old)).rows.plantings).toEqual([older]);
  });

  it('keeps who shares ground and what holds a crop up, and tells an older app that it is newer', async () => {
    const { db, repo } = testDb();
    const { result: plot } = await repo.add('plots', aPlot());
    const planting = {
      plotId: plot.id,
      bedId: null,
      methodId: 'direct-sow' as const,
      layout: 'block' as const,
      seasonYear: 2027,
      plan: {},
      actual: { sowDirect: '2027-05-20' },
      seed: 1,
    };
    const { result: host } = await repo.add('plantings', { ...planting, cropId: 'sweetcorn' });
    const guest = {
      ...planting,
      cropId: 'winter-squash',
      hostId: host.id,
      support: 'arch' as const,
    };
    const { result: squash } = await repo.add('plantings', guest);
    const backup = JSON.stringify(await exportBackup(db, 0));
    const { plantings } = readBackup(backup).rows;
    const { hostId, support } = guest;
    expect(plantings?.find((p) => p.id === squash.id)).toMatchObject({ hostId, support });
    expect(problem(backup, migrations.slice(0, 3))).toBe('newer-version');
  });

  it('keeps the grow list, and reads a backup from before there was one', async () => {
    const { db, repo } = testDb();
    const { result: plot } = await repo.add('plots', aPlot());
    const start = { from: '2027-04-01', to: '2027-04-30' };
    const leeks = { plotId: plot.id, seasonYear: 2027, cropId: 'leek', start };
    const { result: item } = await repo.add('growItems', leeks);
    const backup = await exportBackup(db, 0);
    expect(readBackup(JSON.stringify(backup)).rows.growItems).toEqual([item]);
    expect(problem(JSON.stringify(backup), migrations.slice(0, 4))).toBe('newer-version');
    // From this version on, a file without the list has lost it.
    const { growItems: _, ...tables } = backup.tables;
    expect(problem(JSON.stringify({ ...backup, tables }))).toBe('damaged');
    const { rows } = readBackup(JSON.stringify({ ...backup, schemaVersion: 4, tables }));
    expect(rows.growItems ?? []).toEqual([]);
    expect(rows.plots).toHaveLength(1);
  });

  it('keeps the season of a variety that was added, and tells an older app that it is newer', async () => {
    const { db, repo } = testDb();
    await repo.add('plots', aPlot());
    const { result: row } = await repo.add('customVarieties', {
      cropId: 'broad-bean',
      variety: { id: 'own-saved', name: 'My own beans', methods: [{ id: 'autumn-direct-sow' }] },
    });
    const backup = JSON.stringify(await exportBackup(db, 0));
    expect(readBackup(backup).rows.customVarieties).toEqual([row]);
    expect(problem(backup, migrations.slice(0, 6))).toBe('newer-version');
  });

  it('keeps where the draft has a crop, and tells an older app that it is newer', async () => {
    const { db, repo } = testDb();
    const { result: plot } = await repo.add('plots', aPlot());
    const place = { seasonYear: 2027, bedId: 'bed-4', from: 0, to: 6, kept: true };
    const leeks = { plotId: plot.id, seasonYear: 2027, cropId: 'leek', mustHave: true, place };
    const { result: item } = await repo.add('growItems', leeks);
    const backup = JSON.stringify(await exportBackup(db, 0));
    expect(readBackup(backup).rows.growItems).toEqual([item]);
    expect(problem(backup, migrations.slice(0, 7))).toBe('newer-version');
  });

  it('keeps the household and the plants wanted, and tells an older app that it is newer', async () => {
    const { db, repo } = testDb();
    const { result: plot } = await repo.add('plots', { ...aPlot(), household: 4 });
    const leeks = { plotId: plot.id, seasonYear: 2027, cropId: 'leek', plants: 40 };
    const { result: item } = await repo.add('growItems', leeks);
    const backup = JSON.stringify(await exportBackup(db, 0));
    const { rows } = readBackup(backup);
    expect(rows.plots).toMatchObject([{ household: 4 }]);
    expect(rows.growItems).toEqual([item]);
    expect(problem(backup, migrations.slice(0, 10))).toBe('newer-version');
  });

  it('keeps whether a bed is no-dig, and tells an older app that it is newer', async () => {
    const { db, repo } = testDb();
    const { result: plot } = await repo.add('plots', aPlot());
    await repo.add('beds', { ...aBed(plot.id), noDig: false });
    const backup = JSON.stringify(await exportBackup(db, 0));
    expect(readBackup(backup).rows.beds).toMatchObject([{ noDig: false }]);
    expect(problem(backup, migrations.slice(0, 13))).toBe('newer-version');
  });

  it('keeps which photos a seed packet has, and tells an older app that it is newer', async () => {
    const { db, repo } = testDb();
    await repo.add('plots', aPlot());
    await repo.add('seedPackets', { cropId: 'leek', varietyName: '', photoIds: ['a'] });
    const backup = JSON.stringify(await exportBackup(db, 0));
    expect(readBackup(backup).rows.seedPackets).toMatchObject([{ photoIds: ['a'] }]);
    expect(problem(backup, migrations.slice(0, 14))).toBe('newer-version');
  });

  it('keeps what was read from a thermometer, and tells an older app that it is newer', async () => {
    const { db, repo } = testDb();
    const { result: plot } = await repo.add('plots', aPlot());
    const reading = { plotId: plot.id, date: '2026-12-08', since: '2026-12-01', minC: -3.5 };
    await repo.add('coldReadings', reading);
    const backup = JSON.stringify(await exportBackup(db, 0));
    expect(readBackup(backup).rows.coldReadings).toMatchObject([reading]);
    expect(problem(backup, migrations.slice(0, 15))).toBe('newer-version');
  });

  it('tells an app from before harvests were shifted that a backup is newer', async () => {
    const { db } = await usedDb();
    const backup = JSON.stringify(await exportBackup(db, 0));
    expect(problem(backup, migrations.slice(0, 17))).toBe('newer-version');
  });

  it('brings an older backup up to date with the same steps as the database', async () => {
    const { db } = await usedDb();
    const old = await exportBackup(db, 0);
    const next: Migration = {
      version: (migrations.at(-1)?.version ?? 0) + 1,
      stores: {},
      upgradeRow: (table, row) => (table === 'beds' ? { ...row, notes: 'moved on' } : row),
    };
    const { rows } = readBackup(JSON.stringify(old), [...migrations, next]);
    expect(rows.beds?.every((b) => 'notes' in b && b.notes === 'moved on')).toBe(true);
  });
});
