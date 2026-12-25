import { beforeEach, describe, expect, it } from 'vitest';
import { db, type NewRecord, readLayout, repo } from '@/db';
import type { Structure } from '@/domain/types';
import { isButt } from '@/domain/water';
import { aBed, aPlot } from '@/test/db';
import { dismissTip, moveTo, noteLevel, putButt, setRoof, setSize } from './writes';

const TODAY = '2026-06-15';
const NOW = { date: TODAY, hour: 9 };
const seenNow = { levelAt: TODAY, levelHour: 9 };
let plotId = '';
let bedId = '';

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
  plotId = (await repo.add('plots', aPlot())).result.id;
  bedId = (await repo.add('beds', aBed(plotId))).result.id;
});

const add = async (over: Partial<NewRecord<'structures'>>): Promise<Structure> => {
  const thing = { plotId, name: 'Water butt', kind: 'waterbutt', z: 1 } as const;
  const shape = { type: 'circle', cx: 500, cy: 80, r: 34 } as const;
  return (await repo.add('structures', { ...thing, shape, ...over })).result;
};
const aButt = async (butt: NonNullable<Structure['butt']>) => {
  const row = await add({ butt });
  if (!isButt(row)) throw new Error('Not a butt');
  return row;
};
const stored = async ({ id }: Pick<Structure, 'id'>) => (await db.structures.get(id)) as Structure;

describe('how much a butt holds', () => {
  it('starts a new one off empty', async () => {
    const butt = await add({});
    await setSize(butt, 200, NOW);
    expect((await stored(butt)).butt).toEqual({ capacityL: 200, levelL: 0, ...seenNow });
  });

  it('keeps one that was half full half full, with what fills it', async () => {
    const roof = { roofStructureId: 'shed', roofAreaM2: 2 };
    const seen = { levelAt: '2026-06-01', levelHour: 18 };
    const butt = await aButt({ capacityL: 200, levelL: 100, ...seen, ...roof });
    await setSize(butt, 300, NOW);
    expect((await stored(butt)).butt).toEqual({
      capacityL: 300,
      levelL: 150,
      ...seen,
      ...roof,
    });
  });
});

it('changes what fills a butt, and forgets what did before', async () => {
  const level = { capacityL: 200, levelL: 100, levelAt: '2026-06-01', levelHour: 18 };
  const butt = await aButt({ ...level, roofAreaM2: 6 });
  await setRoof(butt, { roofStructureId: 'shed' });
  expect((await stored(butt)).butt).toEqual({ ...level, roofStructureId: 'shed' });
  await setRoof(butt, {});
  expect((await stored(butt)).butt).toEqual(level);
});

it('notes how full a butt looks, on top of what was taken out that day', async () => {
  const butt = await aButt({ capacityL: 200, levelL: 20, levelAt: '2026-06-01' });
  const watering = { bedId, date: TODAY, kind: 'cans', method: 'can', litres: 30 } as const;
  const { result } = await repo.add('wateringEvents', { ...watering, sourceButtId: butt.id });
  const historyId = await noteLevel(butt, 0.5, NOW, [result]);
  // The estimate takes the day's 30 litres off again.
  expect((await stored(butt)).butt).toMatchObject({ levelL: 130, ...seenNow });
  await repo.undo({ historyId: historyId as number });
  expect((await stored(butt)).butt).toMatchObject({ levelL: 20, levelAt: '2026-06-01' });
});

describe('a butt where one would earn its keep', () => {
  const spot = {
    at: { x: 299.5, y: 80.4 },
    radiusCm: 34,
    walkM: 2,
    nearestBedId: 'b',
    isShaded: false,
  };

  it('stands there empty, on whole centimetres, with the roof that fills it', async () => {
    const shed = await add({ name: 'Shed', kind: 'shed', z: 4 });
    const layout = await readLayout();
    if (!layout) throw new Error('No plot');
    const { id } = await putButt({ spot, capacityL: 200, roofId: shed.id }, layout, NOW);
    expect(await stored({ id })).toMatchObject({
      name: 'Water butt',
      kind: 'waterbutt',
      shape: { type: 'circle', cx: 300, cy: 80, r: 34 },
      z: 5,
      butt: { capacityL: 200, levelL: 0, ...seenNow, roofStructureId: shed.id },
    });
  });

  it('has a name of its own beside others, and no roof when there is none', async () => {
    await add({});
    await add({ name: 'Water butt 3' });
    for (const name of ['Water butt 4', 'Water butt 5']) {
      const layout = await readLayout();
      if (!layout) throw new Error('No plot');
      const { id } = await putButt({ spot, capacityL: 100 }, layout, NOW);
      const { name: given, butt } = await stored({ id });
      expect(given).toBe(name);
      expect(butt).not.toHaveProperty('roofStructureId');
    }
  });

  it('is moved there as it is', async () => {
    const square = await add({ shape: { type: 'rect', x: 0, y: 0, w: 60, h: 60 } });
    await moveTo(square, { x: 200.4, y: 100 });
    expect((await stored(square)).shape).toEqual({ type: 'rect', x: 170, y: 70, w: 60, h: 60 });
  });
});

it('remembers a tip that was turned down', async () => {
  await dismissTip('butt:add:shed');
  const [row] = await db.taskStates.toArray();
  expect(row).toMatchObject({ taskKey: 'butt:add:shed', state: 'dismissed' });
});
