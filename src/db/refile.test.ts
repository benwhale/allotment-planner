import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../data/crops';
import type { Crop, Planting } from '../domain/types';
import { aPlot, testDb } from '../test/db';
import { refileVarieties } from './refile';

const crop = builtInCatalogue.crop('summer-sprouting-broccoli') as Crop;

/** A plot with Tenderette under calabrese, wherever a variety can be written down. */
async function misfiled(varietyId?: string) {
  const { db, repo } = testDb();
  const { result: plot } = await repo.add('plots', aPlot());
  const named = {
    cropId: 'calabrese',
    varietyName: 'Tenderette F1',
    ...(varietyId && { varietyId }),
  };
  const { result: planting } = await repo.add('plantings', {
    ...named,
    plotId: plot.id,
    bedId: null,
    methodId: 'plants',
    layout: 'rows',
    seasonYear: 2026,
    plan: {
      plantOut: { from: '2026-06-15', to: '2026-06-22' },
      firstHarvest: { from: '2026-08-14', to: '2026-09-15' },
      clear: { from: '2026-10-20', to: '2026-10-27' },
    },
    pinned: [{ stage: 'clear', sooner: 0 }],
    actual: { plantOut: '2026-06-15' },
    notes: 'A cross with Chinese kale.',
    seed: 1,
  });
  const { result: harvest } = await repo.add('harvests', {
    plantingId: planting.id,
    date: '2026-08-10',
    quantity: { kind: 'g', g: 300 },
  });
  const { result: item } = await repo.add('growItems', {
    ...named,
    plotId: plot.id,
    seasonYear: 2027,
  });
  const { result: packet } = await repo.add('seedPackets', {
    ...named,
    supplier: 'A shop',
    amount: 'most',
  });
  return { db, repo, planting, harvest, item, packet };
}

describe('Tenderette under calabrese', () => {
  it('goes to summer sprouting broccoli, with everything that was recorded', async () => {
    const { db, repo, planting, harvest, item, packet } = await misfiled();
    await refileVarieties(db, repo);
    const right = { cropId: crop.id, varietyId: 'tenderette' };
    const now = (await db.plantings.get(planting.id)) as Planting;
    expect(now).toMatchObject({ ...right, actual: planting.actual, notes: planting.notes });
    // The day that the user set stays, and the harvest is that of the quicker crop.
    expect(now.plan).toEqual({
      ...planting.plan,
      firstHarvest: { from: '2026-08-04', to: '2026-08-21' },
    });
    expect(await db.harvests.get(harvest.id)).toEqual(harvest);
    expect(await db.growItems.get(item.id)).toMatchObject({ ...right, seasonYear: 2027 });
    expect(await db.seedPackets.get(packet.id)).toMatchObject({ ...right, supplier: 'A shop' });

    // Once is enough.
    const rows = await db.plantings.toArray();
    await refileVarieties(db, repo);
    expect(await db.plantings.toArray()).toEqual(rows);
  });

  it.each([
    ['firstHarvest', { from: '2026-10-01', to: '2026-10-07' }],
    ['lastHarvest', { from: '2026-11-15', to: '2026-11-20' }],
  ] as const)('works out what follows from a %s that the user set', async (stage, day) => {
    const { db, repo, planting } = await misfiled();
    const { plantOut, firstHarvest, clear } = planting.plan;
    const plan = { plantOut, firstHarvest, lastHarvest: clear, clear, [stage]: day };
    await repo.update('plantings', planting.id, { plan, pinned: [{ stage, sooner: 0 }] });
    await refileVarieties(db, repo);
    const now = (await db.plantings.get(planting.id))?.plan;
    expect(now?.[stage]).toEqual(day);
    const starts = [now?.firstHarvest, now?.lastHarvest, now?.clear].map((w) => w?.from ?? '');
    expect(starts).toEqual([...starts].sort());
    expect((now?.clear?.from ?? '') >= day.from).toBe(true);
  });

  it.each([
    ['clear', '2026-09-01'],
    ['clear', '2026-08-10'],
    ['lastHarvest', '2026-08-10'],
  ] as const)('ends the harvest by a %s that the user set to %s', async (stage, date) => {
    const { db, repo, planting } = await misfiled();
    const { plantOut } = planting.plan;
    const day = { from: date, to: date };
    const plan = { plantOut, firstHarvest: day, lastHarvest: day, clear: day };
    await repo.update('plantings', planting.id, { plan, pinned: [{ stage, sooner: 0 }] });
    await refileVarieties(db, repo);
    const now = (await db.plantings.get(planting.id))?.plan;
    expect(now?.[stage]).toEqual(day);
    const ends = [now?.firstHarvest, now?.lastHarvest, now?.clear].map((w) => w?.to ?? '');
    expect(ends).toEqual([...ends].sort());
    expect((now?.firstHarvest?.to ?? '') <= date).toBe(true);
  });

  it('takes the user’s own entry for it along', async () => {
    const { db, repo, planting } = await misfiled('tenderette-f1');
    const { result: own } = await repo.add('customVarieties', {
      cropId: 'calabrese',
      variety: { id: 'tenderette-f1', name: 'Tenderette F1', notes: 'From next door' },
    });
    await refileVarieties(db, repo);
    expect(await db.customVarieties.get(own.id)).toMatchObject({
      cropId: crop.id,
      variety: own.variety,
    });
    expect(await db.plantings.get(planting.id)).toMatchObject({
      cropId: crop.id,
      varietyId: 'tenderette-f1',
    });
  });

  it('leaves real calabrese alone', async () => {
    const { db, repo, planting } = await misfiled();
    await repo.update('plantings', planting.id, { varietyName: 'Marathon' });
    const before = await db.plantings.toArray();
    await refileVarieties(db, repo);
    expect(await db.plantings.toArray()).toEqual(before);
  });
});
