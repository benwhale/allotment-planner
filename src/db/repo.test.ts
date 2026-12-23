import { describe, expect, it } from 'vitest';
import type { New, Planting, Shape } from '../domain/types';
import { aBed, aPlot, testDb } from '../test/db';
import { InvalidRecordError } from './repo';

async function plotAndBed(options?: Parameters<typeof testDb>[0]) {
  const t = testDb(options);
  const { result: plot } = await t.repo.add('plots', aPlot());
  const { result: bed } = await t.repo.add('beds', aBed(plot.id), 'Add bed', { scope: 'layout' });
  return { ...t, plot, bed };
}

const aPlanting = (plotId: string, bedId: string, region?: Shape): New<Planting> => ({
  plotId,
  bedId,
  cropId: 'leek',
  methodId: 'plants',
  layout: 'rows',
  seasonYear: 2027,
  plan: {},
  actual: {},
  seed: 1,
  region,
});

describe('writing', () => {
  it('stamps new rows and bumps changed ones', async () => {
    const { db, repo, clock, plot } = await plotAndBed();
    expect(plot).toMatchObject({ rev: 1, deletedAt: null, createdAt: clock.now });
    clock.now += 1000;
    await repo.update('plots', plot.id, { name: 'Renamed' });
    expect(await db.plots.get(plot.id)).toMatchObject({
      name: 'Renamed',
      rev: 2,
      createdAt: plot.createdAt,
      updatedAt: clock.now,
    });
  });

  it('removes a field that is set to undefined', async () => {
    const { db, repo, bed } = await plotAndBed();
    await repo.update('beds', bed.id, { notes: 'Stony' });
    await repo.update('beds', bed.id, { notes: undefined });
    expect(await db.beds.get(bed.id)).not.toHaveProperty('notes');
  });

  it('rejects bad rows and rolls the whole transaction back', async () => {
    const { db, repo, plot } = await plotAndBed();
    const attempt = repo.transaction('Two beds', async (tx) => {
      await tx.add('beds', aBed(plot.id, { name: 'Good' }));
      await tx.add('beds', aBed(plot.id, { shape: { type: 'rect', x: 0.5, y: 0, w: 10, h: 10 } }));
    });
    await expect(attempt).rejects.toBeInstanceOf(InvalidRecordError);
    expect(await db.beds.count()).toBe(1);
  });

  it('cannot change bookkeeping fields or deleted rows', async () => {
    const { db, repo, bed } = await plotAndBed();
    await repo.update('beds', bed.id, { id: 'other', rev: 99 } as never);
    expect(await db.beds.get(bed.id)).toMatchObject({ id: bed.id, rev: 2 });
    await repo.remove('beds', bed.id);
    await expect(repo.update('beds', bed.id, { name: 'Ghost' })).rejects.toThrow(/No live row/);
  });

  it('keeps deleted rows as tombstones and takes the plantings of a bed with it', async () => {
    const { db, repo, plot, bed } = await plotAndBed();
    const { result: planting } = await repo.add('plantings', aPlanting(plot.id, bed.id));
    const { historyId } = await repo.remove('beds', bed.id);
    expect((await db.beds.get(bed.id))?.deletedAt).not.toBeNull();
    expect((await db.plantings.get(planting.id))?.deletedAt).not.toBeNull();
    await repo.undo({ historyId: historyId ?? -1 });
    expect((await db.beds.get(bed.id))?.deletedAt).toBeNull();
    expect((await db.plantings.get(planting.id))?.deletedAt).toBeNull();
  });
});

describe('cover and mulch history', () => {
  it('logs a dated line when the bed changes', async () => {
    const { db, repo, clock, bed } = await plotAndBed();
    await repo.update('beds', bed.id, { cover: 'cloche', mulch: 'straw' });
    clock.now += 86_400_000;
    await repo.update('beds', bed.id, { cover: 'open' });
    const ledger = await db.amendments.orderBy('id').toArray();
    expect(ledger.map(({ kind, date, cover, mulch }) => ({ kind, date, cover, mulch }))).toEqual([
      { kind: 'covered', date: '2027-04-10', cover: 'cloche' },
      { kind: 'mulch', date: '2027-04-10', mulch: 'straw' },
      { kind: 'uncovered', date: '2027-04-11' },
    ]);
  });

  it('dates the line where the plot is', async () => {
    const { db, repo, clock, plot, bed } = await plotAndBed();
    clock.now = Date.UTC(2027, 3, 10, 23, 30);
    await repo.update('plots', plot.id, {
      location: { lat: 1.5, lon: 2.5, timezone: 'Pacific/Auckland' },
    });
    await repo.update('beds', bed.id, { cover: 'mesh' });
    expect((await db.amendments.toArray())[0]?.date).toBe('2027-04-11');
  });

  it('follows the ledger when a line is added, changed or removed', async () => {
    const { db, repo, bed } = await plotAndBed();
    const cover = async () => (await db.beds.get(bed.id))?.cover;
    const add = (date: string, kind: 'covered' | 'uncovered', put?: 'fleece' | 'mesh') =>
      repo.add('amendments', { bedId: bed.id, date, kind, cover: put });

    const { result: fleece } = await add('2027-04-01', 'covered', 'fleece');
    expect(await cover()).toBe('fleece');
    await add('2027-03-01', 'uncovered'); // older than the fleece: no effect on today
    expect(await cover()).toBe('fleece');
    await add('2027-05-01', 'uncovered'); // in the future: not yet
    expect(await cover()).toBe('fleece');
    await repo.update('amendments', fleece.id, { cover: 'mesh' });
    expect(await cover()).toBe('mesh');
    await repo.remove('amendments', fleece.id);
    expect(await cover()).toBe('open');
    expect(await db.amendments.filter((a) => a.deletedAt === null).count()).toBe(2);
  });

  it('starts the history of a bed that is added covered', async () => {
    const { db, repo, plot } = await plotAndBed();
    await repo.add('beds', aBed(plot.id, { cover: 'polytunnel' }));
    expect(await db.amendments.toArray()).toMatchObject([{ kind: 'covered', cover: 'polytunnel' }]);
  });

  it('needs to know what was put on', async () => {
    const { repo, bed } = await plotAndBed();
    await expect(
      repo.add('amendments', { bedId: bed.id, date: '2027-04-01', kind: 'covered' }),
    ).rejects.toThrow(/covered with/);
  });
});

describe('plantings and their bed', () => {
  it('trims and flags regions when the bed shrinks, and leaves the rest alone', async () => {
    const { db, repo, plot, bed } = await plotAndBed();
    const region = (x: number) => ({ type: 'rect', x, y: 0, w: 100, h: 120 }) as const;
    const ids: string[] = [];
    for (const x of [0, 100, 200]) {
      const { result } = await repo.add('plantings', aPlanting(plot.id, bed.id, region(x)));
      ids.push(result.id);
    }
    await repo.update('beds', bed.id, { shape: { type: 'rect', x: 0, y: 0, w: 150, h: 120 } });
    const [whole, cut, gone] = await db.plantings.bulkGet(ids);
    expect(whole).toMatchObject({ region: region(0), rev: 1 });
    expect(cut).toMatchObject({ region: { x: 100, w: 50 }, needsConfirm: true });
    expect(gone?.region).toBeUndefined();
    expect(gone?.needsConfirm).toBe(true);
  });

  it('does not touch plantings when the bed only moves', async () => {
    const { db, repo, plot, bed } = await plotAndBed();
    const { result } = await repo.add(
      'plantings',
      aPlanting(plot.id, bed.id, { type: 'rect', x: 0, y: 0, w: 100, h: 120 }),
    );
    await repo.update('beds', bed.id, {
      shape: { type: 'rect', x: 500, y: 100, w: 300, h: 120, rotationDeg: 45 },
    });
    expect(await db.plantings.get(result.id)).toEqual(result);
  });
});

describe('undo and redo', () => {
  it('walks back and forth through a scope', async () => {
    const { db, repo, bed } = await plotAndBed();
    const scope = 'layout';
    const name = async () => (await db.beds.get(bed.id))?.name;
    await repo.update('beds', bed.id, { name: 'B' }, 'Rename', { scope });
    await repo.update('beds', bed.id, { name: 'C' }, 'Rename', { scope });
    expect(await repo.undo({ scope })).toEqual({ ok: true, label: 'Rename' });
    expect(await name()).toBe('B');
    await repo.undo({ scope });
    expect(await name()).toBe('Bed 1');
    await repo.undo({ scope });
    expect((await db.beds.get(bed.id))?.deletedAt).not.toBeNull();
    expect(await repo.undo({ scope })).toEqual({ ok: false, reason: 'nothing' });
    for (const expected of ['Bed 1', 'B', 'C']) {
      expect((await repo.redo({ scope })).ok).toBe(true);
      expect(await name()).toBe(expected);
    }
    expect(await repo.redo({ scope })).toEqual({ ok: false, reason: 'nothing' });
  });

  it('forgets undone steps after a new change', async () => {
    const { repo, bed } = await plotAndBed();
    const scope = 'layout';
    await repo.update('beds', bed.id, { name: 'B' }, 'Rename', { scope });
    await repo.undo({ scope });
    await repo.update('beds', bed.id, { name: 'C' }, 'Rename', { scope });
    expect(await repo.redo({ scope })).toEqual({ ok: false, reason: 'nothing' });
  });

  it('keeps scopes apart', async () => {
    const { db, repo, bed } = await plotAndBed();
    await repo.add('wateringEvents', {
      bedId: bed.id,
      date: '2027-04-10',
      kind: 'soak',
      litres: 36,
      method: 'can',
    });
    await repo.undo({ scope: 'layout' });
    expect((await db.wateringEvents.toArray())[0]?.deletedAt).toBeNull();
    expect((await db.beds.get(bed.id))?.deletedAt).not.toBeNull();
  });

  it('takes back one step by id even after later ones', async () => {
    const { db, repo, bed } = await plotAndBed();
    const water = { bedId: bed.id, date: '2027-04-10', kind: 'light', litres: 10 } as const;
    const first = await repo.add('wateringEvents', { ...water, method: 'can' }, 'Water');
    await repo.add('wateringEvents', { ...water, method: 'can' }, 'Water');
    await repo.undo({ historyId: first.historyId ?? -1 });
    expect((await db.wateringEvents.get(first.result.id))?.deletedAt).not.toBeNull();
    expect(await db.wateringEvents.filter((w) => w.deletedAt === null).count()).toBe(1);
    expect(await repo.undo({ historyId: first.historyId ?? -1 })).toEqual({
      ok: false,
      reason: 'nothing',
    });
  });

  it('refuses when a later change touched the same row, or planted in a new bed', async () => {
    const { db, repo, plot, bed } = await plotAndBed();
    const rename = await repo.update('beds', bed.id, { name: 'B' }, 'Rename');
    await repo.update('beds', bed.id, { name: 'C' }, 'Rename');
    expect(await repo.undo({ historyId: rename.historyId ?? -1 })).toEqual({
      ok: false,
      reason: 'changed-since',
    });
    expect((await db.beds.get(bed.id))?.name).toBe('C');

    const added = await repo.add('beds', aBed(plot.id, { name: 'New' }));
    await repo.add('plantings', aPlanting(plot.id, added.result.id));
    expect(await repo.undo({ historyId: added.historyId ?? -1 })).toEqual({
      ok: false,
      reason: 'changed-since',
    });
  });

  it('undoes a cover change together with its ledger line', async () => {
    const { db, repo, bed } = await plotAndBed();
    const { historyId } = await repo.update('beds', bed.id, { cover: 'cloche' });
    await repo.undo({ historyId: historyId ?? -1 });
    expect((await db.beds.get(bed.id))?.cover).toBe('open');
    expect(await db.amendments.filter((a) => a.deletedAt === null).count()).toBe(0);
  });

  it('marks an undone row as changed, so that sync will carry it', async () => {
    const { db, repo, clock, bed } = await plotAndBed();
    const { historyId } = await repo.update('beds', bed.id, { name: 'B' });
    clock.now += 5000;
    await repo.undo({ historyId: historyId ?? -1 });
    expect(await db.beds.get(bed.id)).toMatchObject({ rev: 3, updatedAt: clock.now });
  });

  it('keeps photo files out of the history but brings them back', async () => {
    const { db, repo } = testDb();
    const blob = new Blob(['x'], { type: 'image/jpeg' });
    const { result } = await repo.add('photos', { blob, width: 1, height: 1, takenAt: 0 });
    const { historyId } = await repo.remove('photos', result.id);
    expect(JSON.stringify(await db.editHistory.toArray())).not.toContain('blob');
    expect(await repo.undo({ historyId: historyId ?? -1 })).toMatchObject({ ok: true });
    expect(await db.photos.get(result.id)).toMatchObject({ deletedAt: null, width: 1 });
    expect(await db.photos.get(result.id)).toHaveProperty('blob');
  });

  it('keeps the last 100 steps', async () => {
    const { db, repo, bed } = await plotAndBed();
    for (let i = 0; i < 105; i++) await repo.update('beds', bed.id, { name: `Bed ${i}` });
    expect(await db.editHistory.count()).toBe(100);
  });
});

describe('demo mode', () => {
  it('never stores the location', async () => {
    const { db, repo, plot } = await plotAndBed({ locationInMemoryOnly: true });
    const location = { lat: 1.5, lon: 2.5, timezone: 'Europe/London', label: 'Madeup' };
    await repo.update('plots', plot.id, { location });
    await repo.update('plots', plot.id, { name: 'Renamed' });
    const stored = await db.plots.get(plot.id);
    expect(stored).not.toHaveProperty('location');
    expect(JSON.stringify(await db.editHistory.toArray())).not.toContain('Madeup');
    expect(stored && repo.withLocation(stored).location).toEqual(location);
    await repo.update('plots', plot.id, { location: undefined });
    expect(stored && repo.withLocation(stored).location).toBeUndefined();
  });
});

describe('settings', () => {
  it('falls back to defaults and validates', async () => {
    const { repo } = testDb();
    expect(await repo.getSetting('theme')).toBe('system');
    await repo.setSetting('theme', 'sun');
    expect(await repo.getSetting('theme')).toBe('sun');
    await expect(repo.setSetting('theme', 'pink' as never)).rejects.toThrow();
  });
});
