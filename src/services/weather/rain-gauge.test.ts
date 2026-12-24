import { describe, expect, it } from 'vitest';
import { aPlot, testDb } from '@/test/db';
import { saveRainReadings } from './rain-gauge';

async function setUp() {
  const on = testDb();
  const { result: plot } = await on.repo.add('plots', aPlot());
  const readings = async () =>
    (await on.db.rainReadings.toArray())
      .filter((r) => r.deletedAt === null)
      .map((r) => [r.date, r.mm]);
  return { ...on, plot, readings, save: saveRainReadings.bind(null, plot.id), on };
}

describe('saveRainReadings', () => {
  it('replaces an earlier reading for the same day', async () => {
    const { save, readings, on } = await setUp();
    await save([{ date: '2027-06-01', mm: 4 }], { on });
    await save([{ date: '2027-06-01', mm: 6.5 }], { on });
    expect(await readings()).toEqual([['2027-06-01', 6.5]]);
  });

  it('saves several days as one step to undo', async () => {
    const { save, readings, repo, on } = await setUp();
    await save([{ date: '2027-06-01', mm: 4 }], { on });
    const { historyId } = await save(
      [
        { date: '2027-06-01', mm: 1 },
        { date: '2027-06-02', mm: 2 },
      ],
      { on },
    );
    expect(await readings()).toHaveLength(2);
    expect(await repo.undo({ historyId: historyId ?? -1 })).toMatchObject({ ok: true });
    expect(await readings()).toEqual([['2027-06-01', 4]]);
  });

  it('leaves other plots alone', async () => {
    const { save, readings, repo, on } = await setUp();
    const { result: other } = await repo.add('plots', aPlot());
    await repo.add('rainReadings', { plotId: other.id, date: '2027-06-01', mm: 9 });
    await save([{ date: '2027-06-01', mm: 4 }], { on });
    expect(await readings()).toHaveLength(2);
  });
});
