import { describe, expect, it } from 'vitest';
import {
  bounds,
  centroid,
  clipRegion,
  localBedShape,
  toWorld,
  translate,
} from '../domain/geometry';
import type { New, Pin, Planting, Rect, Shape } from '../domain/types';
import { aBed, aPlot, testDb } from '../test/db';
import { exportBackup, readBackup } from './export';
import { InvalidRecordError, type RecordPatch, type Tx } from './repo';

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

  it('opens the bed when a line is changed to say so', async () => {
    const { db, repo, bed } = await plotAndBed();
    const date = '2027-04-01';
    const line = { bedId: bed.id, date } as const;
    const covered = await repo.add('amendments', { ...line, kind: 'covered', cover: 'mesh' });
    const mulched = await repo.add('amendments', { ...line, kind: 'mulch', mulch: 'straw' });
    expect(await db.beds.get(bed.id)).toMatchObject({ cover: 'mesh', mulch: 'straw' });
    await repo.update('amendments', covered.result.id, { kind: 'uncovered' });
    await repo.update('amendments', mulched.result.id, { kind: 'mulch-removed' });
    expect(await db.beds.get(bed.id)).toMatchObject({ cover: 'open', mulch: 'none' });
  });

  it('takes up a future line when its day has come', async () => {
    const { db, repo, clock, bed } = await plotAndBed();
    await repo.add('amendments', {
      bedId: bed.id,
      date: '2027-04-20',
      kind: 'covered',
      cover: 'fleece',
    });
    await repo.settleLedger();
    expect((await db.beds.get(bed.id))?.cover).toBe('open');
    clock.now += 10 * 86_400_000;
    await repo.settleLedger();
    expect((await db.beds.get(bed.id))?.cover).toBe('fleece');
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
    // Not "the whole bed", which is what no region means for a planting that has a bed.
    expect(gone).toMatchObject({ bedId: null, needsConfirm: true });
    expect(gone?.region).toBeUndefined();
  });

  it('leaves crops where they stand when the bed grows or shrinks on its left', async () => {
    const { db, repo, plot, bed } = await plotAndBed();
    const scope = 'layout';
    const region = (x: number, w = 100) => ({ type: 'rect', x, y: 0, w, h: 120 }) as const;
    const ids: string[] = [];
    for (const x of [0, 200]) {
      const { result } = await repo.add('plantings', aPlanting(plot.id, bed.id, region(x)));
      ids.push(result.id);
    }
    const read = async () => {
      const rows = await db.plantings.bulkGet(ids);
      return rows.map((p) => [p?.region, p?.needsConfirm]);
    };
    const reshape = (x: number, w: number) =>
      repo.update('beds', bed.id, { shape: { type: 'rect', x, y: 0, w, h: 120 } }, 'Resize', {
        scope,
      });

    await reshape(-50, 350);
    expect(await read()).toEqual([
      [region(50), undefined],
      [region(250), undefined],
    ]);
    // Now 20 cm short of where the first crop starts.
    await reshape(20, 280);
    expect(await read()).toEqual([
      [region(0, 80), true],
      [region(180), undefined],
    ]);

    // Undo puts back what was, and carries a crop that came later.
    const { result: later } = await repo.add(
      'plantings',
      aPlanting(plot.id, bed.id, region(100, 50)),
    );
    expect((await repo.undo({ scope })).ok).toBe(true);
    expect(await read()).toEqual([
      [region(50), undefined],
      [region(250), undefined],
    ]);
    expect((await db.plantings.get(later.id))?.region).toEqual(region(170, 50));
  });

  it('keeps the crop in the middle of a turned bed that becomes round, and gives back the others', async () => {
    const { db, repo, plot, bed } = await plotAndBed();
    const scope = 'layout';
    const region = (x: number) => ({ type: 'rect', x, y: 0, w: 100, h: 120 }) as const;
    const turned = { type: 'rect', x: 0, y: 0, w: 300, h: 120, rotationDeg: 90 } as const;
    await repo.update('beds', bed.id, { shape: turned }, 'Turn', { scope });
    const ids: string[] = [];
    for (const x of [0, 100, 200]) {
      const { result } = await repo.add('plantings', aPlanting(plot.id, bed.id, region(x)));
      ids.push(result.id);
    }
    const before = await db.plantings.bulkGet(ids);
    const round = { type: 'circle', cx: 150, cy: 60, r: 60 } as const;
    await repo.update('beds', bed.id, { shape: round }, 'Shape', { scope });
    const [left, middle, right] = await db.plantings.bulkGet(ids);
    // 100 to 200 of 300 cm is 10 to 110 of 120, still in the middle.
    expect(middle?.bedId).toBe(bed.id);
    expect(bounds(middle?.region as Shape).x).toBeGreaterThanOrEqual(10);
    expect(centroid(middle?.region as Shape).x).toBeCloseTo(60, -1);
    expect([left?.bedId, right?.bedId]).toEqual([null, null]);

    expect((await repo.undo({ scope })).ok).toBe(true);
    const after = await db.plantings.bulkGet(ids);
    expect(after.map((p) => [p?.bedId, p?.region])).toEqual(
      before.map((p) => [p?.bedId, p?.region]),
    );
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

describe('the last harvest', () => {
  const setUp = async () => {
    const t = await plotAndBed();
    const { result: planting } = await t.repo.add('plantings', aPlanting(t.plot.id, t.bed.id));
    const lastHarvest = async () => (await t.db.plantings.get(planting.id))?.actual.lastHarvest;
    const pick = (date: string, final?: boolean) =>
      t.repo.add('harvests', {
        plantingId: planting.id,
        date,
        quantity: { kind: 'count', n: 3 },
        final,
      });
    return { ...t, planting, lastHarvest, pick };
  };

  it('is set by a final harvest and cleared when that is withdrawn', async () => {
    const { repo, lastHarvest, pick } = await setUp();
    await pick('2027-04-01');
    expect(await lastHarvest()).toBeUndefined();
    const { result, historyId } = await pick('2027-04-08', true);
    expect(await lastHarvest()).toBe('2027-04-08');
    await repo.update('harvests', result.id, { date: '2027-04-09' });
    expect(await lastHarvest()).toBe('2027-04-09');
    await repo.update('harvests', result.id, { final: undefined });
    expect(await lastHarvest()).toBeUndefined();
    expect(historyId).not.toBeNull();
  });

  it('leaves a date that the user set', async () => {
    const { repo, planting, lastHarvest, pick } = await setUp();
    await repo.update('plantings', planting.id, { actual: { lastHarvest: '2027-04-05' } });
    const { result } = await pick('2027-04-01');
    await repo.remove('harvests', result.id);
    expect(await lastHarvest()).toBe('2027-04-05');
  });

  it('goes with the harvest when that is undone', async () => {
    const { repo, lastHarvest, pick } = await setUp();
    const { historyId } = await pick('2027-04-08', true);
    await repo.undo({ historyId: historyId ?? -1 });
    expect(await lastHarvest()).toBeUndefined();
  });
});

describe('observations', () => {
  it('need something observed', async () => {
    const { repo } = testDb();
    const date = '2027-05-20';
    await repo.add('observations', { plantingId: 'p', date, milestone: 'first-flower' });
    await repo.add('observations', { plantingId: 'p', date, heightCm: 45 });
    await expect(repo.add('observations', { plantingId: 'p', date })).rejects.toThrow(/needs/);
    await expect(repo.add('observations', { date, heightCm: 4 })).rejects.toThrow(/belongs/);
    await expect(
      repo.add('observations', { plantingId: 'p', treeId: 't', date, heightCm: 4 }),
    ).rejects.toThrow(/belongs/);
  });
});

describe('undo and redo', () => {
  it('walks back and forth through a scope', async () => {
    const { db, repo, bed } = await plotAndBed();
    const scope = 'layout';
    const name = async () => (await db.beds.get(bed.id))?.name;
    await repo.update('beds', bed.id, { name: 'B' }, 'Rename', { scope });
    await repo.update('beds', bed.id, { name: 'C' }, 'Rename', { scope });
    expect(await repo.undo({ scope })).toMatchObject({ ok: true, label: 'Rename' });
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

  it('says which step it was, so that a screen can go back to how it was then', async () => {
    const { repo, bed } = await plotAndBed();
    const scope = 'layout';
    const { historyId } = await repo.update('beds', bed.id, { name: 'B' }, 'Rename', { scope });
    expect(historyId).not.toBeNull();
    expect(await repo.undo({ scope })).toMatchObject({ historyId });
    expect(await repo.redo({ scope })).toMatchObject({ historyId });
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

  it('redoes the step undone last, even out of order', async () => {
    const { db, repo, plot } = await plotAndBed();
    const scope = 'layout';
    const add = async (name: string) => {
      const { result, historyId } = await repo.add('beds', aBed(plot.id, { name }), name, {
        scope,
      });
      return { id: result.id, historyId: historyId ?? -1 };
    };
    const a = await add('A');
    await add('B');
    await add('C');
    await repo.undo({ historyId: a.historyId });
    await repo.undo({ scope });
    expect(await repo.redo({ scope })).toMatchObject({ ok: true, label: 'C' });
    expect(await repo.redo({ scope })).toMatchObject({ ok: true, label: 'A' });
    expect((await db.beds.get(a.id))?.deletedAt).toBeNull();
  });

  it('does not bring a planting back into a bed that has gone', async () => {
    const { db, repo, plot, bed } = await plotAndBed();
    const { result } = await repo.add('plantings', aPlanting(plot.id, bed.id));
    const removed = await repo.remove('plantings', result.id);
    await repo.remove('beds', bed.id);
    expect(await repo.undo({ historyId: removed.historyId ?? -1 })).toEqual({
      ok: false,
      reason: 'changed-since',
    });
    expect((await db.plantings.get(result.id))?.deletedAt).not.toBeNull();
  });

  it('trims plantings when it makes a bed smaller again, and restores them on redo', async () => {
    const { db, repo, plot, bed } = await plotAndBed();
    const scope = 'layout';
    const wide = { type: 'rect', x: 0, y: 0, w: 500, h: 120 } as const;
    await repo.update('beds', bed.id, { shape: wide }, 'Widen', { scope });
    const region = { type: 'rect', x: 250, y: 0, w: 150, h: 120 } as const;
    const { result } = await repo.add('plantings', aPlanting(plot.id, bed.id, region));
    expect((await repo.undo({ scope })).ok).toBe(true);
    expect(await db.plantings.get(result.id)).toMatchObject({
      region: { x: 250, w: 50 },
      needsConfirm: true,
    });
    expect((await repo.redo({ scope })).ok).toBe(true);
    const back = await db.plantings.get(result.id);
    expect(back?.region).toEqual(region);
    expect(back).not.toHaveProperty('needsConfirm');
    expect((await db.beds.get(bed.id))?.shape).toEqual(wide);
  });

  it('trims a planting that comes back to a smaller bed', async () => {
    const { db, repo, plot, bed } = await plotAndBed();
    const region = { type: 'rect', x: 100, y: 0, w: 200, h: 120 } as const;
    const { result } = await repo.add('plantings', aPlanting(plot.id, bed.id, region));
    const removed = await repo.remove('plantings', result.id);
    await repo.update('beds', bed.id, { shape: { type: 'rect', x: 0, y: 0, w: 150, h: 120 } });
    expect((await repo.undo({ historyId: removed.historyId ?? -1 })).ok).toBe(true);
    expect(await db.plantings.get(result.id)).toMatchObject({
      region: { x: 100, w: 50 },
      needsConfirm: true,
    });
  });

  it('trims a planting that moves back to a smaller bed', async () => {
    const { db, repo, plot, bed } = await plotAndBed();
    const { result: other } = await repo.add('beds', aBed(plot.id, { name: 'Other' }));
    const region = { type: 'rect', x: 100, y: 0, w: 200, h: 120 } as const;
    const { result } = await repo.add('plantings', aPlanting(plot.id, bed.id, region));
    const moved = await repo.update('plantings', result.id, { bedId: other.id });
    await repo.update('beds', bed.id, { shape: { type: 'rect', x: 0, y: 0, w: 150, h: 120 } });
    expect((await repo.undo({ historyId: moved.historyId ?? -1 })).ok).toBe(true);
    expect(await db.plantings.get(result.id)).toMatchObject({
      bedId: bed.id,
      region: { x: 100, w: 50 },
      needsConfirm: true,
    });
  });

  it('brings a bed back exactly, with a planting that overhangs its round edge', async () => {
    const { db, repo, plot } = await plotAndBed();
    const shape = { type: 'circle', cx: 100, cy: 100, r: 100 } as const;
    const { result: round } = await repo.add('beds', aBed(plot.id, { shape }));
    const square = { type: 'rect', x: 0, y: 0, w: 200, h: 200 } as const;
    const { result } = await repo.add('plantings', aPlanting(plot.id, round.id, square));
    const { historyId } = await repo.remove('beds', round.id);
    expect((await repo.undo({ historyId: historyId ?? -1 })).ok).toBe(true);
    expect((await db.plantings.get(result.id))?.region).toEqual(square);
  });

  it('keeps the cover that a later ledger line still says', async () => {
    const { db, repo, bed } = await plotAndBed();
    const cover = { bedId: bed.id, kind: 'covered', cover: 'fleece' } as const;
    const first = await repo.add('amendments', { ...cover, date: '2027-03-01' });
    await repo.add('amendments', { ...cover, date: '2027-04-01' });
    expect((await repo.undo({ historyId: first.historyId ?? -1 })).ok).toBe(true);
    expect((await db.beds.get(bed.id))?.cover).toBe('fleece');
  });

  it('puts back what the step changed, and keeps what was done since', async () => {
    const { db, repo, bed } = await plotAndBed();
    const scope = 'layout';
    const shape = { type: 'rect', x: 400, y: 0, w: 300, h: 120 } as const;
    await repo.update('beds', bed.id, { shape }, 'Move', { scope });
    await repo.update('beds', bed.id, { cover: 'fleece', notes: 'Stony' });
    expect((await repo.undo({ scope })).ok).toBe(true);
    const later = { cover: 'fleece', notes: 'Stony' };
    expect(await db.beds.get(bed.id)).toMatchObject({ shape: bed.shape, ...later });
    expect((await repo.redo({ scope })).ok).toBe(true);
    expect(await db.beds.get(bed.id)).toMatchObject({ shape, ...later });
  });

  it('leaves no step for a change that changes nothing', async () => {
    const { repo, bed } = await plotAndBed();
    const scope = 'layout';
    await repo.update('beds', bed.id, { name: 'B' }, 'Rename', { scope });
    await repo.undo({ scope });
    const { historyId } = await repo.update('beds', bed.id, { name: bed.name }, 'Rename', {
      scope,
    });
    expect(historyId).toBeNull();
    expect(await repo.redo({ scope })).toMatchObject({ ok: true, label: 'Rename' });
  });

  it('steps past a stale step when undo is pressed again', async () => {
    const { db, repo, plot, bed } = await plotAndBed();
    const scope = 'layout';
    await repo.update('beds', bed.id, { name: 'B' }, 'Rename', { scope });
    const { result } = await repo.add('beds', aBed(plot.id, { name: 'New' }), 'New', { scope });
    await repo.update('beds', result.id, { notes: 'From another screen' });
    expect(await repo.undo({ scope })).toEqual({ ok: false, reason: 'changed-since' });
    expect(await repo.undo({ scope })).toMatchObject({ ok: true, label: 'Rename' });
    expect((await db.beds.get(bed.id))?.name).toBe('Bed 1');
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
    const jpeg = new TextEncoder().encode('x').buffer;
    const { result } = await repo.add('photos', { jpeg, width: 1, height: 1, takenAt: 0 });
    const { historyId } = await repo.remove('photos', result.id);
    expect(JSON.stringify(await db.editHistory.toArray())).not.toContain('jpeg');
    expect(await repo.undo({ historyId: historyId ?? -1 })).toMatchObject({ ok: true });
    expect(await db.photos.get(result.id)).toMatchObject({ deletedAt: null, width: 1 });
    expect(await db.photos.get(result.id)).toHaveProperty('jpeg');
  });

  it('keeps the last 100 steps', async () => {
    const { db, repo, bed } = await plotAndBed();
    for (let i = 0; i < 105; i++) await repo.update('beds', bed.id, { name: `Bed ${i}` });
    expect(await db.editHistory.count()).toBe(100);
  });
});

describe('undo where a bed and its crops both changed', () => {
  const scope = 'layout';
  const strip = (x: number, w: number): Rect => ({ type: 'rect', x, y: 0, w, h: 120 });

  /** Two crops of 1.5 m, side by side in a bed of 3 m. */
  async function twoCrops() {
    const t = await plotAndBed();
    const add = async (x: number) =>
      (await t.repo.add('plantings', aPlanting(t.plot.id, t.bed.id, strip(x, 150)))).result.id;
    const [near, far] = [await add(0), await add(150)];
    const reshape = (x: number, w: number) =>
      t.repo.update('beds', t.bed.id, { shape: strip(x, w) }, 'Resize', { scope });
    const sow = (id: string) =>
      t.repo.update('plantings', id, { actual: { sowDirect: '2027-04-10' } });
    return { ...t, near, far, reshape, sow };
  }

  it('takes back a resize after its crops were logged, or moved in the bed', async () => {
    const { db, repo, bed, near, far, reshape, sow } = await twoCrops();
    await reshape(-50, 350);
    await sow(near);
    await repo.update('plantings', far, { region: strip(250, 100) });
    expect((await repo.undo({ scope })).ok).toBe(true);
    expect((await db.beds.get(bed.id))?.shape).toEqual(bed.shape);
    expect(await db.plantings.get(near)).toMatchObject({
      region: strip(0, 150),
      actual: { sowDirect: '2027-04-10' },
    });
    expect((await db.plantings.get(far))?.region).toEqual(strip(200, 100));
  });

  it('takes back what was logged after the bed got another corner', async () => {
    const { db, repo, near, reshape, sow } = await twoCrops();
    const { historyId } = await sow(near);
    await reshape(-50, 350);
    expect((await repo.undo({ historyId: historyId ?? -1 })).ok).toBe(true);
    expect(await db.plantings.get(near)).toMatchObject({ region: strip(50, 150), actual: {} });
  });

  it('brings a crop back to where it stood, not onto its neighbour', async () => {
    const { db, repo, near, far, reshape } = await twoCrops();
    const { historyId } = await repo.remove('plantings', near);
    await reshape(100, 200);
    expect((await repo.undo({ historyId: historyId ?? -1 })).ok).toBe(true);
    expect(await db.plantings.get(near)).toMatchObject({
      region: strip(0, 50),
      needsConfirm: true,
    });
    expect((await db.plantings.get(far))?.region).toEqual(strip(50, 150));
  });

  it('is not held up by a crop that was trimmed and then changed or deleted', async () => {
    const { db, repo, bed, near, far, reshape } = await twoCrops();
    await reshape(0, 100); // cuts the first and leaves no room for the second
    await repo.update('plantings', near, { region: strip(0, 60), needsConfirm: undefined });
    await repo.remove('plantings', far);
    expect((await repo.undo({ scope })).ok).toBe(true);
    expect((await db.beds.get(bed.id))?.shape).toEqual(bed.shape);
    expect((await db.plantings.get(near))?.region).toEqual(strip(0, 60));
    expect((await db.plantings.get(far))?.deletedAt).not.toBeNull();
  });

  it('is held up by it in a step that does not say which crops it changed itself', async () => {
    const { db, repo, bed, near, reshape } = await twoCrops();
    const { historyId } = await reshape(0, 100);
    // As the first version of the app kept its steps.
    await db.editHistory.where({ id: historyId ?? -1 }).modify((step) => {
      delete step.touched;
    });
    await repo.update('plantings', near, { region: strip(0, 60), needsConfirm: undefined });
    expect(await repo.undo({ scope })).toEqual({ ok: false, reason: 'changed-since' });
    expect((await db.beds.get(bed.id))?.shape).toEqual(strip(0, 100));
  });

  it('forgets the "check me" of a trimmed crop, confirmed or not', async () => {
    const { db, repo, near, far, reshape } = await twoCrops();
    await reshape(0, 200);
    await repo.update('plantings', far, { needsConfirm: undefined });
    expect((await repo.undo({ scope })).ok).toBe(true);
    for (const [id, x] of [
      [near, 0],
      [far, 150],
    ] as const) {
      const crop = await db.plantings.get(id);
      expect(crop?.region).toEqual(strip(x, 150));
      expect(crop?.needsConfirm).toBeUndefined();
    }
  });

  /** An L with a wide foot, whose inner corner is at the given height. */
  const ell = (y: number) => ({
    type: 'polygon' as const,
    points: [
      [0, 0],
      [300, 0],
      [300, y],
      [120, y],
      [120, 200],
      [0, 200],
    ] as [number, number][],
  });
  const round = (r: number): Shape => ({ type: 'circle', cx: 100, cy: 100, r });

  it.each([
    ['round', round(100), round(120), { type: 'rect', x: 0, y: 0, w: 100, h: 200 }],
    ['L-shaped', ell(60), ell(120), { type: 'rect', x: 60, y: 20, w: 120, h: 120 }],
  ] as [string, Shape, Shape, Rect][])(
    'puts a crop over the edge of a %s bed back as it was',
    async (_, small, large, region) => {
      const { db, repo, plot } = await plotAndBed();
      const { result: bed } = await repo.add('beds', aBed(plot.id, { shape: small }));
      const { result: crop } = await repo.add('plantings', aPlanting(plot.id, bed.id, region));
      await repo.update('beds', bed.id, { shape: large }, 'Resize', { scope });
      const grown = (await db.plantings.get(crop.id))?.region;
      expect((await repo.undo({ scope })).ok).toBe(true);
      const back = await db.plantings.get(crop.id);
      expect(back?.region).toEqual(region);
      expect(back?.needsConfirm).toBeUndefined();
      expect((await repo.redo({ scope })).ok).toBe(true);
      expect((await db.plantings.get(crop.id))?.region).toEqual(grown);
    },
  );

  it.each([
    ['round', round(100), { type: 'rect', x: 0, y: 0, w: 60, h: 60 }],
    ['L-shaped', ell(60), { type: 'rect', x: 150, y: 0, w: 150, h: 200 }],
  ] as [string, Shape, Rect][])(
    'puts a crop that is half off a %s bed back as it was, when the bed is as it was',
    async (_, shape, region) => {
      const { db, repo, plot } = await plotAndBed();
      const { result: bed } = await repo.add('beds', aBed(plot.id, { shape }));
      const { result: crop } = await repo.add('plantings', aPlanting(plot.id, bed.id, region));
      const isBack = async () => {
        const back = await db.plantings.get(crop.id);
        expect(back).toMatchObject({ deletedAt: null, region });
        expect(back?.needsConfirm).toBeUndefined();
      };
      await repo.undo({ scope: 'general' });
      await repo.redo({ scope: 'general' });
      await isBack();

      const change = { region: { type: 'rect', x: 60, y: 60, w: 40, h: 40 } } as const;
      for (const edit of [
        () => repo.update('plantings', crop.id, { actual: { sowDirect: '2027-04-10' } }),
        () => repo.update('plantings', crop.id, change),
        () => repo.remove('plantings', crop.id),
      ]) {
        const { historyId } = await edit();
        await repo.update('beds', bed.id, { shape: translate(shape, 50, 0) }, 'Move', { scope });
        expect((await repo.undo({ historyId: historyId ?? -1 })).ok).toBe(true);
        await isBack();
        await repo.undo({ scope });
      }
    },
  );

  it('puts a crop that is half off its bed back as it was after a move to another', async () => {
    const { db, repo, plot } = await plotAndBed();
    const region = { type: 'rect', x: 0, y: 0, w: 60, h: 60 } as const;
    const roundBed = async (r: number) =>
      (await repo.add('beds', aBed(plot.id, { shape: round(r) }))).result.id;
    const [from, to] = [await roundBed(100), await roundBed(110)];
    const { result: crop } = await repo.add('plantings', aPlanting(plot.id, from, region));
    await repo.update('plantings', crop.id, { bedId: to }, 'Move', { scope });
    for (const [step, bedId] of [
      ['undo', from],
      ['redo', to],
    ] as const) {
      expect((await repo[step]({ scope })).ok).toBe(true);
      const back = await db.plantings.get(crop.id);
      expect(back).toMatchObject({ bedId, region });
      expect(back?.needsConfirm).toBeUndefined();
    }
  });

  it.each([
    ['sideways', (at: number, size: number): Rect => ({ ...strip(at, size), h: 200 })],
    ['up', (at: number, size: number): Rect => ({ type: 'rect', x: 0, y: at, w: 200, h: size })],
  ])('trims a crop whose bed looks the same but has gone %s under it', async (_, along) => {
    const { db, repo, plot } = await plotAndBed();
    const { result: bed } = await repo.add('beds', aBed(plot.id, { shape: along(0, 200) }));
    const add = repo.add('plantings', aPlanting(plot.id, bed.id, along(100, 100)));
    const { id } = (await add).result;
    const { historyId } = await repo.update('plantings', id, { region: along(100, 30) });
    await repo.update('beds', bed.id, { shape: along(-50, 250) });
    await repo.update('beds', bed.id, { shape: along(-50, 200) });
    expect((await repo.undo({ historyId: historyId ?? -1 })).ok).toBe(true);
    expect(await db.plantings.get(id)).toMatchObject({
      region: along(150, 50),
      needsConfirm: true,
    });
  });

  it('leaves crops where they stand when a resize is taken back out of order', async () => {
    const { db, repo, bed, near, far, reshape } = await twoCrops();
    const { historyId } = await reshape(-50, 350);
    await reshape(-100, 400);
    await reshape(-100, 350); // cuts 50 cm off the far crop
    await reshape(-50, 350); // no other size, so this moves the bed with its crops
    expect((await repo.undo({ historyId: historyId ?? -1 })).ok).toBe(true);
    expect((await db.beds.get(bed.id))?.shape).toEqual(strip(0, 300));
    expect((await db.plantings.get(near))?.region).toEqual(strip(50, 150));
    expect((await db.plantings.get(far))?.region).toEqual(strip(200, 100));
  });

  it('puts a crop back whole once the resize after it is taken back too', async () => {
    const { db, repo, plot, bed } = await plotAndBed();
    const region = { type: 'rect', x: 150, y: 0, w: 150, h: 200 } as const;
    const { points } = ell(60);
    await repo.update('beds', bed.id, { shape: ell(60) });
    const { result: crop } = await repo.add('plantings', aPlanting(plot.id, bed.id, region));
    const { historyId } = await repo.remove('plantings', crop.id);
    const wider = points.map(([x, y]): [number, number] => [x === 0 ? -50 : x, y]);
    await repo.update('beds', bed.id, { shape: { type: 'polygon', points: wider } }, 'Resize', {
      scope,
    });
    expect((await repo.undo({ scope })).ok).toBe(true);
    expect((await repo.undo({ historyId: historyId ?? -1 })).ok).toBe(true);
    expect((await db.plantings.get(crop.id))?.region).toEqual(region);
  });

  it('takes back a bed that changed its shape twice in one step', async () => {
    const { db, repo, bed, near, far } = await twoCrops();
    const moveAndResize = async (tx: Tx) => {
      await tx.update('beds', bed.id, { shape: strip(500, 300) });
      await tx.update('beds', bed.id, { shape: strip(450, 350) });
    };
    await repo.transaction('Move and resize', moveAndResize, { scope });
    expect((await repo.undo({ scope })).ok).toBe(true);
    expect((await db.plantings.get(near))?.region).toEqual(strip(0, 150));
    expect((await db.plantings.get(far))?.region).toEqual(strip(150, 150));
  });

  it('trims a crop that gets its old place back in a bed that is smaller now', async () => {
    const { db, repo, near, reshape } = await twoCrops();
    const { historyId } = await repo.update('plantings', near, { region: strip(200, 100) });
    await reshape(100, 200);
    expect((await repo.undo({ historyId: historyId ?? -1 })).ok).toBe(true);
    expect(await db.plantings.get(near)).toMatchObject({
      region: strip(0, 50),
      needsConfirm: true,
    });
  });

  it('trims a crop that was moved after a step that changed it and its bed', async () => {
    const { db, repo, bed, near } = await twoCrops();
    const growAndSow = async (tx: Tx) => {
      await tx.update('beds', bed.id, { shape: strip(0, 500) });
      await tx.update('plantings', near, { actual: { sowDirect: '2027-04-10' } });
    };
    await repo.transaction('Grow and sow', growAndSow, { scope });
    await repo.update('plantings', near, { region: strip(250, 100) });
    expect((await repo.undo({ scope })).ok).toBe(true);
    expect(await db.plantings.get(near)).toMatchObject({
      region: strip(250, 50),
      needsConfirm: true,
      actual: {},
    });
  });

  it('takes back both the bed and the crop of a step, or neither', async () => {
    const { db, repo, plot, bed, near } = await twoCrops();
    const { result: other } = await repo.add('beds', aBed(plot.id, { name: 'Bed 2' }));
    const update = (patch: RecordPatch<'plantings'>) => (tx: Tx) =>
      tx.update('plantings', near, patch);
    const plant = (tx: Tx) => tx.add('plantings', aPlanting(plot.id, bed.id, strip(0, 10)));
    const steps: [string, RecordPatch<'beds'>, (tx: Tx) => Promise<Planting>][] = [
      ['cover and sow', { cover: 'fleece' }, update({ actual: { sowDirect: '2027-04-10' } })],
      ['cover and move', { cover: 'mesh' }, update({ region: strip(10, 100) })],
      ['resize and move', { shape: strip(-50, 350) }, update({ region: strip(20, 100) })],
      ['cover and plant', { cover: 'fleece' }, plant],
      ['note and move away', { notes: 'Stony' }, update({ bedId: other.id })],
    ];
    for (const [i, [label, patch, touch]] of steps.entries()) {
      const { result: crop, historyId } = await repo.transaction(label, async (tx) => {
        await tx.update('beds', bed.id, patch);
        return touch(tx);
      });
      await repo.update('plantings', crop.id, {
        region: strip(0, 50 + i),
        actual: { sowDirect: `2027-05-0${i + 1}` },
      });
      expect(await repo.undo({ historyId: historyId ?? -1 }), label).toMatchObject({ ok: false });
      expect(await db.beds.get(bed.id), label).toMatchObject(patch);
    }
  });

  it('takes back a new bed with its crops when one of them has been deleted since', async () => {
    const { db, repo, plot, bed } = await plotAndBed();
    const { result: ids } = await repo.transaction('Copy', async (tx) => {
      const { id } = await tx.add('beds', aBed(plot.id, { name: 'Copy' }));
      const crops = [0, 150].map((x) => tx.add('plantings', aPlanting(plot.id, id, strip(x, 150))));
      return [id, ...(await Promise.all(crops)).map((p) => p.id)];
    });
    const { historyId } = await repo.remove('plantings', ids[1] as string);
    const copy = (await db.editHistory.toArray()).find((e) => e.label === 'Copy');
    expect((await repo.undo({ historyId: copy?.id ?? -1 })).ok).toBe(true);
    expect((await db.beds.toArray()).filter((b) => b.deletedAt === null)).toHaveLength(1);
    expect((await db.plantings.toArray()).every((p) => p.deletedAt !== null)).toBe(true);
    expect((await repo.undo({ historyId: historyId ?? -1 })).ok).toBe(false);
    expect((await db.beds.get(bed.id))?.deletedAt).toBeNull();
  });

  it('does not take back half of what belongs together', async () => {
    const { db, repo, plot, near } = await twoCrops();
    const { result: other } = await repo.add('beds', aBed(plot.id, { name: 'Bed 2' }));
    const { result: barrel } = await repo.add('structures', {
      plotId: plot.id,
      name: 'Barrel',
      shape: round(30),
      z: 1,
      kind: 'other',
    });
    const sown = { sowDirect: { from: '2027-04-01', to: '2027-04-14' } };
    const butt = { capacityL: 200, levelL: 0, levelAt: '2027-01-01' };
    const refuses = async <T extends 'plantings' | 'structures' | 'growItems'>(
      table: T,
      id: string,
      first: RecordPatch<T>,
      second: RecordPatch<T>,
    ) => {
      const { historyId } = await repo.update(table, id, first);
      await repo.update(table, id, second);
      expect(await repo.undo({ historyId: historyId ?? -1 })).toMatchObject({ ok: false });
      expect(await db.table(table).get(id)).toMatchObject({ ...first, ...second });
    };
    await refuses('plantings', near, { cropId: 'carrot' }, { varietyId: 'nantes-2' });
    await refuses('plantings', near, { region: strip(0, 100) }, { bedId: other.id });
    await refuses('plantings', near, { hostId: 'sweetcorn' }, { region: strip(0, 90) });
    await refuses('plantings', near, { region: strip(0, 80) }, { hostId: 'leeks' });
    const pinned: Pin[] = [{ stage: 'sowDirect', sooner: 0 }];
    await refuses('plantings', near, { plan: sown }, { pinned });
    await refuses('structures', barrel.id, { kind: 'waterbutt' }, { butt });
    const { result: item } = await repo.add('growItems', {
      plotId: plot.id,
      seasonYear: 2027,
      cropId: 'leek',
    });
    const start = { from: '2027-03-01', to: '2027-03-31' };
    await refuses('growItems', item.id, { start }, { methodId: 'plants' });
    const later = { from: '2028-03-01', to: '2028-03-31' };
    await refuses('growItems', item.id, { seasonYear: 2028 }, { start: later });
  });

  it('takes back one crop of the grow list, or one decision about it, and leaves the rest', async () => {
    const { db, repo, plot } = await plotAndBed();
    const wanted = { plotId: plot.id, seasonYear: 2027 };
    const { result: leek, historyId: added } = await repo.add('growItems', {
      ...wanted,
      cropId: 'leek',
    });
    const { result: garlic } = await repo.add('growItems', { ...wanted, cropId: 'garlic' });
    const start = { from: '2026-10-01', to: '2026-10-31' };
    const { historyId } = await repo.update('growItems', garlic.id, { start });
    await repo.update('growItems', garlic.id, { amount: 'lots' });
    expect(await repo.undo({ historyId: historyId ?? -1 })).toMatchObject({ ok: true });
    expect(await db.growItems.get(garlic.id)).toMatchObject({ amount: 'lots' });
    expect(await db.growItems.get(garlic.id)).not.toHaveProperty('start');

    expect(await repo.undo({ historyId: added ?? -1 })).toMatchObject({ ok: true });
    expect((await db.growItems.get(leek.id))?.deletedAt).not.toBeNull();
    expect((await db.growItems.get(garlic.id))?.deletedAt).toBeNull();
  });

  it('takes a line in a log back whole or not at all', async () => {
    const { db, repo, bed } = await plotAndBed();
    const { result: line } = await repo.add('wateringEvents', {
      bedId: bed.id,
      date: '2027-06-01',
      kind: 'cans',
      litres: 20,
      method: 'can',
    });
    const { historyId } = await repo.update('wateringEvents', line.id, { litres: 30 });
    await repo.update('wateringEvents', line.id, { date: '2027-06-02' });
    expect(await repo.undo({ historyId: historyId ?? -1 })).toMatchObject({ ok: false });
    expect(await db.wateringEvents.get(line.id)).toMatchObject({ litres: 30, date: '2027-06-02' });
  });

  /** One side moved and the opposite one kept in place, as in the map editor. */
  function stretched(bed: Rect, side: 'left' | 'right' | 'top' | 'bottom', by: number): Rect {
    const w = bed.w + (side === 'left' || side === 'right' ? by : 0);
    const h = bed.h + (side === 'top' || side === 'bottom' ? by : 0);
    const centre = toWorld(bed, {
      x: side === 'left' ? bed.w - w / 2 : w / 2,
      y: side === 'top' ? bed.h - h / 2 : h / 2,
    });
    return { ...bed, x: Math.round(centre.x - w / 2), y: Math.round(centre.y - h / 2), w, h };
  }

  it.each([
    ['upright', strip(500, 300)],
    ['turned 30 degrees', { ...strip(500, 300), rotationDeg: 30 }],
    ['turned 90 degrees', { ...strip(500, 300), rotationDeg: 90 }],
    ['round', round(100)],
    ['L-shaped', ell(80)],
    ['L-shaped, turned 90 degrees', { ...ell(80), rotationDeg: 90 }],
  ] as [string, Shape][])(
    'is exact for any run of edits: %s',
    { timeout: 30_000 },
    async (name, start) => {
      let seed = name.length;
      const pick = <T>(from: readonly T[]) => {
        seed = (seed * 48271) % 2147483647;
        return from[seed % from.length] as T;
      };
      const reshaped = (shape: Shape): Shape => {
        const by = pick([-45, -20, -1, 1, 25, 60]);
        if (shape.type === 'circle') return { ...shape, r: Math.max(40, shape.r + by) };
        if (shape.type === 'rect') {
          const isSmall = Math.min(shape.w, shape.h) < 60;
          return stretched(shape, pick(['left', 'right', 'top', 'bottom']), isSmall ? 25 : by);
        }
        // One side of the L goes in or out. Both of its corners are on the same line.
        const [axis, line] = pick([
          [0, 0],
          [0, 120],
          [1, 0],
          [1, 200],
        ] as const);
        const points = shape.points.map(([x, y]): [number, number] => {
          const isOn = Math.abs((axis === 0 ? x : y) - line) < 50;
          return axis === 0 ? [isOn ? x + by : x, y] : [x, isOn ? y + by : y];
        });
        return { ...shape, points };
      };

      for (let run = 0; run < 10; run++) {
        const { db, repo, bed, near, far } = await twoCrops();
        const crops = [near, far];
        await repo.update('beds', bed.id, { shape: start });
        const read = async () => ({
          shape: (await db.beds.get(bed.id))?.shape as Shape,
          crops: (await db.plantings.bulkGet(crops)).map(
            (p) => p && { ...p, updatedAt: 0, rev: 0, actual: p.deletedAt ? {} : p.actual },
          ),
        });
        const first = await read();
        const isLayoutOnly = run % 2 === 0;
        const edits: (number | null)[] = [];
        for (let i = 0; i < 8; i++) {
          const { shape } = await read();
          const crop = await db.plantings.get(pick(crops));
          const kind = pick(['reshape', 'reshape', 'reshape', 'move', 'log', 'delete', 'replant']);
          if (kind === 'reshape' || kind === 'move') {
            const next = kind === 'move' ? translate(shape, 35, 10) : reshaped(shape);
            const done = await repo.update('beds', bed.id, { shape: next }, kind, { scope });
            edits.push(done.historyId);
          } else if (crop?.deletedAt === null) {
            const spot = clipRegion(strip(pick([0, 60, 150]), 90), localBedShape(shape));
            const patch =
              kind === 'log' || isLayoutOnly || !spot
                ? { actual: { sowDirect: `2027-05-1${i}` } }
                : { region: spot };
            const done =
              kind === 'delete'
                ? await repo.remove('plantings', crop.id)
                : await repo.update('plantings', crop.id, patch);
            edits.push(done.historyId);
          }
        }
        if (!isLayoutOnly) {
          // Everything in turn puts everything back.
          for (const historyId of edits.reverse()) {
            if (historyId === null) continue;
            expect(await repo.undo({ historyId })).toMatchObject({ ok: true });
          }
          expect(await read()).toEqual(first);
        } else {
          // The layout alone goes back past the logs, and crops that are still there with it.
          while ((await repo.undo({ scope })).ok);
          const last = await read();
          expect(last.shape).toEqual(first.shape);
          for (const [i, crop] of last.crops.entries()) {
            if (crop?.deletedAt === null) expect(crop.region).toEqual(first.crops[i]?.region);
          }
        }
      }
    },
  );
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

describe('failed transactions', () => {
  it('forget a location that was only in memory', async () => {
    const { db, repo, plot } = await plotAndBed({ locationInMemoryOnly: true });
    const attempt = repo.transaction('Move', async (tx) => {
      await tx.update('plots', plot.id, {
        location: { lat: 1.5, lon: 2.5, timezone: 'Europe/London' },
      });
      throw new Error('Stop');
    });
    await expect(attempt).rejects.toThrow('Stop');
    const stored = await db.plots.get(plot.id);
    expect(stored && repo.withLocation(stored).location).toBeUndefined();
  });

  it('reject a time zone that does not exist', async () => {
    const { repo } = testDb();
    const location = { lat: 1.5, lon: 2.5, timezone: 'Mars/Olympus' };
    await expect(repo.add('plots', aPlot({ location }))).rejects.toThrow(/time zone/);
  });
});

describe('the welcome', () => {
  const asked = { welcome: false, hidden: true };
  const over = { welcome: true, hidden: true };

  it('is over with the first thing that anybody enters', async () => {
    const { repo } = testDb();
    await repo.setSetting('onboardingChecklist', asked);
    const checklist = () => repo.getSetting('onboardingChecklist');
    // Neither what the app writes itself, nor where the plot is, nor a step that failed.
    const { result: plot } = await repo.add('plots', aPlot(), 'Plot', { undoable: false });
    await expect(
      repo.transaction('Broken', async (tx) => {
        await tx.add('beds', aBed(plot.id));
        throw new Error('No');
      }),
    ).rejects.toThrow('No');
    expect(await checklist()).toEqual(asked);
    const { historyId } = await repo.add('beds', aBed(plot.id));
    expect(await checklist()).toEqual(over);
    await repo.undo({ historyId: historyId ?? 0 });
    expect(await checklist()).toEqual(over);
  });

  it.each(['replace', 'merge'] as const)('is over with a restored backup (%s)', async (mode) => {
    const { db, repo } = testDb();
    await repo.add('plots', aPlot(), 'Plot', { undoable: false });
    await repo.setSetting('onboardingChecklist', asked);
    await repo.importBackup(readBackup(JSON.stringify(await exportBackup(db, 0))), mode);
    expect(await repo.getSetting('onboardingChecklist')).toEqual(over);
  });

  it('is nothing to a plot from before there was one', async () => {
    const { repo } = testDb();
    await repo.add('plots', aPlot());
    expect(await repo.getSetting('onboardingChecklist')).toEqual({});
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

  it('remember the frosts that were seen, and forget what they cannot read', async () => {
    const { db, repo } = testDb();
    expect(await repo.getSetting('frostSeen')).toBeNull();
    const seen = {
      plotAt: 1,
      forecastAt: 2,
      until: '2027-05-19',
      nights: [{ date: '2027-05-15', tMinC: -1.2 }],
      shift: { date: '2027-05-14', tMinC: -0.5, on: '2027-05-12' },
    };
    await repo.setSetting('frostSeen', seen);
    expect(await repo.getSetting('frostSeen')).toEqual(seen);
    await db.settings.put({ key: 'frostSeen', value: { nights: 'an older shape' } });
    expect(await repo.getSetting('frostSeen')).toBeNull();
  });
});

describe('weather cache', () => {
  const day = {
    key: '1.50,2.50:2027-04-10',
    date: '2027-04-10',
    kind: 'forecast' as const,
    rainMm: 3,
    et0Mm: 2.1,
    tMinC: 1.2,
    tMaxC: 11,
    fetchedAt: 1,
  };

  it('keeps the hourly rain and the night, and replaces a day by its key', async () => {
    const { db, repo } = testDb();
    await repo.putWeatherDays([day]);
    const fuller = {
      ...day,
      weatherCode: 61,
      sunHours: 4.5,
      rainByHourMm: Array.from({ length: 24 }, (_, h) => (h < 3 ? 1 : 0)),
      night: { minC: 0.4, cloudPct: 20, windKmh: 5 },
    };
    await repo.putWeatherDays([fuller]);
    expect(await db.weatherDays.toArray()).toEqual([fuller]);
  });

  it('rejects a part day of hourly rain and a part year of normals', async () => {
    const { repo } = testDb();
    await expect(repo.putWeatherDays([{ ...day, rainByHourMm: [1, 2] }])).rejects.toThrow();
    const months = Array.from({ length: 12 }, () => 1);
    const stats = {
      key: '1.50,2.50',
      computedAt: 1,
      years: 1,
      lastFrostDoy: [100],
      firstFrostDoy: [null],
      lastGrassFrostDoy: [120],
    };
    const normals = { tMinC: months, tMaxC: months, rainMm: months, et0Mm: months };
    await repo.putClimateStats({ ...stats, normals });
    await expect(
      repo.putClimateStats({ ...stats, normals: { ...normals, rainMm: [1] } }),
    ).rejects.toThrow();
  });
});
