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

  it('takes the place of the reading it puts right, on every day that had a share of it', async () => {
    const { save, readings, repo, on } = await setUp();
    await save([{ date: '2027-06-01', mm: 9 }], { on });
    const days = ['2027-06-02', '2027-06-03', '2027-06-04'];
    await save(
      days.map((date) => ({ date, mm: 2 })),
      { on },
    );
    const instead = (await on.db.rainReadings.toArray()).filter((r) => days.includes(r.date));
    const { historyId } = await save([{ date: '2027-06-04', mm: 15 }], { instead, on });
    expect(await readings()).toEqual([
      ['2027-06-01', 9],
      ['2027-06-04', 15],
    ]);
    await repo.undo({ historyId: historyId ?? -1 });
    expect((await readings()).map(([, mm]) => mm)).toEqual([9, 2, 2, 2]);
  });

  it('leaves other plots alone', async () => {
    const { save, readings, repo, on } = await setUp();
    const { result: other } = await repo.add('plots', aPlot());
    await repo.add('rainReadings', { plotId: other.id, date: '2027-06-01', mm: 9 });
    await save([{ date: '2027-06-01', mm: 4 }], { on });
    expect(await readings()).toHaveLength(2);
  });
});
