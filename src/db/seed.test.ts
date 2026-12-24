import { describe, expect, it } from 'vitest';
import { bounds, contains } from '../domain/geometry';
import { testDb } from '../test/db';
import { seedIfEmpty, starterPlot } from './seed';

describe('starter plot', () => {
  it('seeds the layout once, filling gaps from defaults', async () => {
    const { db, repo } = testDb();
    expect(await seedIfEmpty(db, repo)).toBe(true);
    expect(await seedIfEmpty(db, repo)).toBe(false);

    const starter = starterPlot();
    expect(await db.plots.count()).toBe(1);
    expect(await db.beds.count()).toBe(starter.beds.length);
    expect(await db.areas.count()).toBe(starter.areas.length);
    expect(await db.trees.count()).toBe(starter.trees.length);
    expect(await db.structures.count()).toBe(starter.structures.length);
    expect(await db.plantings.count()).toBe(starter.plantings.length);
    expect(await db.editHistory.count()).toBe(0);

    const plot = await db.plots.toCollection().first();
    const bed = await db.beds.filter((b) => b.name === 'Bed 5').first();
    expect(bed).toMatchObject({
      plotId: plot?.id,
      use: 'annual',
      soil: 'loam',
      soilDepthCm: null,
      raised: false,
      cover: 'open',
      mulch: 'none',
      exposure: 'normal',
      slope: false,
      z: 5,
    });
  });

  it('adds what was already growing, with dates marked as guesses', async () => {
    const { db, repo } = testDb();
    await seedIfEmpty(db, repo, starterPlot(), '2026-12-28');
    const beds = new Map((await db.beds.toArray()).map((b) => [b.id, b.name]));
    const plantings = await db.plantings.orderBy('id').toArray();
    const summary = plantings.map((p) => [
      beds.get(p.bedId ?? ''),
      p.cropId,
      p.varietyId,
      p.methodId,
      p.seasonYear,
      p.actual,
    ]);
    expect(summary).toEqual([
      ['Bed 1', 'parsnip', 'gladiator', 'direct-sow', 2026, { sowDirect: '2026-04-15' }],
      ['Bed 8', 'leek', 'musselburgh', 'plants', 2026, { plantOut: '2026-06-25' }],
      ['Bed 6', 'purple-sprouting-broccoli', 'claret', 'plants', 2027, { plantOut: '2026-06-25' }],
      ['Rhubarb bed', 'rhubarb', undefined, 'plants', 2026, { plantOut: '2023-11-15' }],
      ['Strawberry bed', 'strawberry', undefined, 'plants', 2026, { plantOut: '2024-08-20' }],
    ]);
    expect(plantings.every((p) => p.needsConfirm)).toBe(true);
  });

  it('counts crops standing in early spring as last season', async () => {
    const { db, repo } = testDb();
    await seedIfEmpty(db, repo, starterPlot(), '2027-02-10');
    const leeks = await db.plantings.filter((p) => p.cropId === 'leek').first();
    expect(leeks).toMatchObject({ seasonYear: 2026, actual: { plantOut: '2026-06-25' } });
  });

  it('never dates a crop that is already growing in the future', async () => {
    const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
    for (const today of months.map((m) => `2027-${m}-01`)) {
      const { db, repo } = testDb();
      await seedIfEmpty(db, repo, starterPlot(), today);
      const started = (await db.plantings.toArray()).flatMap((p) => Object.values(p.actual));
      expect(started.length).toBeGreaterThan(0);
      expect(started.filter((date) => date > today)).toEqual([]);
    }
  });

  it('seeds once when two calls race', async () => {
    const { db, repo } = testDb();
    const done = await Promise.all([seedIfEmpty(db, repo), seedIfEmpty(db, repo)]);
    expect(done.filter(Boolean)).toHaveLength(1);
    expect(await db.plots.count()).toBe(1);
  });

  it('does not come back after the user deletes the plot', async () => {
    const { db, repo } = testDb();
    await seedIfEmpty(db, repo);
    const plot = await db.plots.toCollection().first();
    await repo.remove('plots', plot?.id ?? '');
    expect(await seedIfEmpty(db, repo)).toBe(false);
  });

  it('fits everything on the plot and marks guesses to be checked', () => {
    const { plot, beds, areas, structures } = starterPlot();
    const ground = { type: 'rect', x: 0, y: 0, w: plot.widthCm, h: plot.heightCm } as const;
    for (const { shape } of [...beds, ...areas, ...structures]) {
      const b = bounds(shape);
      expect(contains(ground, b)).toBe(true);
      expect(contains(ground, { x: b.x + b.w, y: b.y + b.h })).toBe(true);
    }
    // The owner said "hedge and a tree stump" but not which is which, so the stump is a guess.
    const stump = structures.find((s) => s.kind === 'stump');
    expect(stump?.needsConfirm).toBe(true);
    expect(areas.filter((a) => a.kind === 'hedge').length).toBeGreaterThan(0);
  });
});
