import { describe, expect, it } from 'vitest';
import { aPlanting, apple, leek, tomato } from '@/domain/schedule/test-crops';
import type { Crop } from '@/domain/types';
import { aBed, aPlot, testDb } from '@/test/db';
import { logHarvest } from './log';

const date = '2027-10-02';
const quantity = { kind: 'rough', size: 'bowl' } as const;

async function setUp(crop: Crop) {
  const on = testDb();
  const { result: plot } = await on.repo.add('plots', aPlot());
  const { result: bed } = await on.repo.add('beds', aBed(plot.id));
  const { id: _, ...fields } = aPlanting(crop, {
    plotId: plot.id,
    bedId: bed.id,
    actual: { plantOut: '2027-06-10' },
  });
  const { result: planting } = await on.repo.add('plantings', fields);
  const from = { plantingId: planting.id, bedId: bed.id };
  const actual = async () => (await on.db.plantings.get(planting.id))?.actual;
  return { on, from, actual };
}

describe('logHarvest', () => {
  it('writes down what was picked, and leaves the planting to go on', async () => {
    const { on, from, actual } = await setUp(tomato);
    const { result } = await logHarvest({ from, crop: tomato, date, quantity }, on);
    expect(result).toMatchObject({ ...from, date, quantity });
    expect(result).not.toHaveProperty('final');
    expect(await actual()).toEqual({ plantOut: '2027-06-10' });
  });

  it('ends the season with the last of it, and one step takes all of that back', async () => {
    const { on, from, actual } = await setUp(tomato);
    const { historyId } = await logHarvest(
      { from, crop: tomato, date, quantity, isLast: true },
      on,
    );
    expect(await actual()).toEqual({ plantOut: '2027-06-10', lastHarvest: date });
    expect(await on.repo.undo({ historyId: historyId ?? -1 })).toMatchObject({ ok: true });
    expect(await actual()).toEqual({ plantOut: '2027-06-10' });
    expect((await on.db.harvests.toArray()).filter((h) => h.deletedAt === null)).toEqual([]);
  });

  it('clears the ground with the last of a crop that is lifted', async () => {
    const { on, from, actual } = await setUp(leek);
    await logHarvest(
      { from, crop: leek, date, quantity: { kind: 'count', n: 6 }, isLast: true },
      on,
    );
    expect(await actual()).toEqual({ plantOut: '2027-06-10', lastHarvest: date, clear: date });
  });

  it('takes a harvest from a tree', async () => {
    const { on } = await setUp(tomato);
    const from = { treeId: '01a2a784-dae6-7036-a9f1-1a0437d3e775' };
    const { result } = await logHarvest({ from, crop: apple, date, quantity, isLast: true }, on);
    expect(result).toMatchObject({ ...from, final: true });
  });
});
