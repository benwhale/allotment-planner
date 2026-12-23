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
    expect(await db.plantings.count()).toBe(0);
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
