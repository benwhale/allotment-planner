import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../data/crops';
import { addDays } from '../domain/dates';
import { bounds, contains } from '../domain/geometry';
import {
  editWindow,
  expectationOf,
  resetWindow,
  type ScheduleContext,
  seasonAhead,
  statusOf,
} from '../domain/schedule';
import type { Crop, DateWindow, Planting } from '../domain/types';
import { testDb } from '../test/db';
import { correctGuesses, seedIfEmpty, starterPlot } from './seed';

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

  it('adds what was already growing, and marks the dates that are guesses', async () => {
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
      // The owner said: long established, and going into their third year in 2027.
      ['Rhubarb bed', 'rhubarb', undefined, 'plants', 2026, {}],
      ['Strawberry bed', 'strawberry', undefined, 'plants', 2026, { plantOut: '2025-04-01' }],
    ]);
    expect(plantings.map((p) => p.needsConfirm)).toEqual([true, true, true, undefined, undefined]);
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

  it('has the first opening ask its questions, once', async () => {
    const { db, repo } = testDb();
    await seedIfEmpty(db, repo);
    expect(await repo.getSetting('onboardingChecklist')).toEqual({ welcome: false });
    await repo.setSetting('onboardingChecklist', { welcome: true });
    await seedIfEmpty(db, repo);
    expect(await repo.getSetting('onboardingChecklist')).toEqual({ welcome: true });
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

type Asked = { row: Planting; ctx: ScheduleContext };
type StoredPlan = ReturnType<typeof editWindow>;

describe('a plot that was set up with older guesses', () => {
  const today = '2026-12-24';

  async function olderPlot() {
    const { db, repo } = testDb();
    const starter = starterPlot();
    const plantings = starter.plantings.map(({ notes: _, ...p }) => {
      const guess = { rhubarb: '2023-11-15', strawberry: '2024-08-20' }[p.cropId];
      return { ...p, needsConfirm: true, startedAround: guess ?? p.startedAround };
    });
    await seedIfEmpty(db, repo, { ...starter, plantings }, today);
    const crop = async (id: string) =>
      (await db.plantings.filter((p) => p.cropId === id).first()) as Planting;
    return { db, repo, crop };
  }

  it('gets what the owner has told us since, once', async () => {
    const { db, repo, crop } = await olderPlot();
    const parsnip = await crop('parsnip');
    await correctGuesses(db, repo);

    const fresh = testDb();
    await seedIfEmpty(fresh.db, fresh.repo, starterPlot(), today);
    const contents = async (from: typeof db) =>
      (await from.plantings.toCollection().sortBy('seed')).map(
        ({ id: _, plotId: _p, bedId: _b, createdAt: _c, updatedAt: _u, rev: _r, ...rest }) => rest,
      );
    expect(await contents(db)).toEqual(await contents(fresh.db));
    expect(await crop('parsnip')).toEqual(parsnip);
    expect(await db.editHistory.count()).toBe(0);

    const rhubarb = await crop('rhubarb');
    await correctGuesses(db, repo);
    expect(await crop('rhubarb')).toEqual(rhubarb);
  });

  it('keeps every date that the user has changed or confirmed, and what was deleted', async () => {
    const { db, repo, crop } = await olderPlot();
    await repo.update('plantings', (await crop('rhubarb')).id, { needsConfirm: undefined });
    const { id } = await crop('strawberry');
    await repo.update('plantings', id, { actual: { plantOut: '2024-09-01' } });
    const before = await db.plantings.toArray();
    await correctGuesses(db, repo);
    expect(await db.plantings.toArray()).toEqual(before);

    const other = await olderPlot();
    await other.repo.remove('plantings', (await other.crop('rhubarb')).id);
    const gone = await other.crop('rhubarb');
    await correctGuesses(other.db, other.repo);
    expect(await other.crop('rhubarb')).toEqual(gone);
  });

  it('keeps everything else that the user has noted', async () => {
    const { db, repo, crop } = await olderPlot();
    const { id, actual } = await crop('strawberry');
    const mine = { varietyId: 'honeoye', varietyName: 'Honeoye', notes: 'From next door.' };
    await repo.update('plantings', id, {
      ...mine,
      actual: { ...actual, firstHarvest: '2026-06-12' },
    });
    await correctGuesses(db, repo);
    const row = await crop('strawberry');
    expect(row).toMatchObject({
      ...mine,
      actual: { plantOut: '2025-04-01', firstHarvest: '2026-06-12' },
    });
    expect(row.needsConfirm).toBeUndefined();
  });

  describe('for which the user had made plans', () => {
    /** Stores a change of dates as the plantings screens do. */
    const planned = async (id: 'rhubarb' | 'strawberry', change: (ctx: Asked) => StoredPlan) => {
      const { db, repo, crop } = await olderPlot();
      const ctx = { crop: builtInCatalogue.crop(id) as Crop, today };
      const row = await crop(id);
      const { plan, pinned } = change({ row, ctx });
      await repo.update('plantings', row.id, {
        plan,
        pinned: pinned.length > 0 ? pinned : undefined,
      });
      await correctGuesses(db, repo);
      const now = await crop(id);
      const expectation = expectationOf(now, ctx);
      return {
        now,
        expectation,
        season: seasonAhead(expectation, ctx),
        status: statusOf(now, today, ctx.crop),
      };
    };
    const autumn = { from: '2027-10-01', to: '2027-10-01' };

    it.each([
      ['rhubarb', { plantOut: undefined }, '2027-04-15'],
      ['strawberry', { plantOut: '2025-04-01' }, '2027-06-05'],
    ] as const)('leaves the %s in the ground and keeps the plan', async (id, start, opens) => {
      const cleared = await planned(id, ({ row, ctx }) => editWindow(row, 'clear', autumn, ctx));
      const clear = cleared.expectation.get('clear');
      expect(clear?.due).toEqual(autumn);

      const kept = await planned(id, ({ row, ctx }) => {
        const change = editWindow(row, 'clear', autumn, ctx);
        return resetWindow({ ...row, ...change }, 'clear', ctx);
      });
      expect(kept.expectation.get('clear')).toBeUndefined();

      const moved = await planned(id, ({ row, ctx }) => {
        const first = expectationOf(row, ctx).get('firstHarvest')?.due as DateWindow;
        return editWindow(row, 'firstHarvest', { ...first, from: addDays(first.from, 20) }, ctx);
      });
      for (const { now, expectation, season, status } of [cleared, kept, moved]) {
        expect(expectation.lapsed).toBe(false);
        expect(expectation.get('plantOut')?.expected.from).toBe(start.plantOut);
        expect(now.actual.plantOut).toBe(start.plantOut);
        expect(now.needsConfirm).toBeUndefined();
        expect(status).toBe('planted-out');
        expect(season?.from).toBe(opens);
      }
    });
  });
});
