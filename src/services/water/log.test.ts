import { describe, expect, it } from 'vitest';
import type { SoakSize } from '@/domain/water';
import { aBed, aPlot, testDb } from '@/test/db';
import { logWatering } from './log';

const date = '2027-07-20';

async function setUp() {
  const on = testDb();
  const { result: plot } = await on.repo.add('plots', aPlot());
  const add = async (over: Omit<SoakSize, 'bedId'>): Promise<SoakSize> => {
    const { result } = await on.repo.add('beds', aBed(plot.id));
    return { bedId: result.id, ...over };
  };
  const dry = await add({ needLitres: 62.4, soakLitres: 80, wateredAreaM2: 3.6 });
  const fine = await add({ needLitres: 0, soakLitres: 30, wateredAreaM2: 1.8 });
  const logged = async () =>
    (await on.db.wateringEvents.orderBy('id').toArray()).filter((e) => e.deletedAt === null);
  return { ...on, on, dry, fine, logged, defaults: plot.defaults };
}

describe('logWatering', () => {
  it('works out the litres bed by bed, and takes one step to undo', async () => {
    const { on, repo, dry, fine, logged, defaults } = await setUp();
    const { historyId } = await logWatering([dry, fine], { kind: 'soak' }, { date, defaults, on });
    expect(await logged()).toMatchObject([
      { bedId: dry.bedId, date, kind: 'soak', litres: 63, method: 'can' },
      { bedId: fine.bedId, date, kind: 'soak', litres: 30, method: 'can' },
    ]);
    expect(await repo.undo({ historyId: historyId ?? -1 })).toMatchObject({ ok: true });
    expect(await logged()).toEqual([]);
  });

  it('gives a bed its own amount, when the water only goes part of the way', async () => {
    const { on, dry, fine, logged, defaults } = await setUp();
    const choice = { kind: 'cans', cans: 2 } as const;
    await logWatering([fine, { ...dry, choice }], { kind: 'soak' }, { date, defaults, on });
    expect(await logged()).toMatchObject([
      { bedId: fine.bedId, kind: 'soak', litres: 30 },
      { bedId: dry.bedId, kind: 'cans', litres: 20 },
    ]);
  });

  it('remembers which butt the water came from', async () => {
    const { on, repo, dry, logged, defaults } = await setUp();
    const plotId = (await on.db.beds.get(dry.bedId))?.plotId ?? '';
    const { result: butt } = await repo.add('structures', {
      plotId,
      kind: 'waterbutt',
      name: 'Butt',
      shape: { type: 'circle', cx: 50, cy: 50, r: 30 },
      z: 0,
      heightCm: 90,
      butt: { capacityL: 200, levelL: 200, levelAt: '2027-07-01' },
    });
    await logWatering([dry], { kind: 'cans', cans: 3 }, { date, defaults, on });
    await logWatering(
      [dry],
      { kind: 'cans', cans: 2 },
      { date, defaults, sourceButtId: butt.id, on },
    );
    const [mains, fromButt] = await logged();
    expect(mains).toMatchObject({ kind: 'cans', litres: 30 });
    expect(mains).not.toHaveProperty('sourceButtId');
    expect(fromButt).toMatchObject({ litres: 20, sourceButtId: butt.id });
  });
});
