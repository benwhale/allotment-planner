import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, type NewRecord, readLayout, repo } from '@/db';
import type { Structure } from '@/domain/types';
import { type Butt, isButt, linkKey } from '@/domain/water';
import { aBed, aPlot } from '@/test/db';
import {
  changeRoof,
  dismissTip,
  type FilledBy,
  linkRoof,
  moveTo,
  noteLevel,
  putButt,
  setSize,
} from './writes';

const TODAY = '2026-06-15';
const NOW = { date: TODAY, hour: 9 };
const seenNow = { levelAt: TODAY, levelHour: 9 };
let plotId = '';
let bedId = '';

/** The time at the plot, which is on summer time. The database needs real timers. */
const clock = (hour: number) => vi.setSystemTime(new Date(`${TODAY}T0${hour}:30:00+01:00`));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  clock(9);
  await Promise.all(db.tables.map((table) => table.clear()));
  plotId = (await repo.add('plots', aPlot())).result.id;
  bedId = (await repo.add('beds', aBed(plotId))).result.id;
});

afterEach(() => {
  vi.useRealTimers();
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

/** Forty litres, taken out of a butt this morning. */
const pour = async (butt: Structure) => {
  const watering = { bedId, date: TODAY, kind: 'cans', method: 'can', litres: 40 } as const;
  await repo.add('wateringEvents', { ...watering, sourceButtId: butt.id });
};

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

  it('leaves out of that what had been taken out by then', async () => {
    const butt = await aButt({ capacityL: 200, levelL: 20, levelAt: '2026-06-01' });
    clock(8);
    await pour(butt);
    clock(9);
    await noteLevel(butt, 0.5, NOW);
    await setSize(await stored(butt), 1000, NOW);
    // The estimate takes the 40 litres off again, which leaves it half full.
    expect((await stored(butt)).butt).toMatchObject({ capacityL: 1000, levelL: 540 });
  });
});

describe('what fills a butt', () => {
  const old = { capacityL: 200, levelL: 100, levelAt: '2026-06-01', levelHour: 18 };
  const aShed = () => add({ name: 'Shed', kind: 'shed' });
  const change = async (butt: Butt, filledBy: FilledBy, litres: Record<string, number>) => {
    const layout = await readLayout();
    if (!layout) throw new Error('No plot');
    const levels = new Map(Object.entries(litres).map(([id, levelL]) => [id, { levelL }]));
    return changeRoof(butt, filledBy, layout, levels, NOW);
  };

  it('has been the roof beside it all along, if the user says so', async () => {
    const butt = await aButt({ ...old, roofAreaM2: 6 });
    await linkRoof(butt, 'shed');
    expect((await stored(butt)).butt).toEqual({ ...old, roofStructureId: 'shed' });
  });

  it('is something else from now on, and what is in it stays in it', async () => {
    const shed = await aShed();
    const butt = await aButt({ ...old, roofStructureId: shed.id });
    await pour(butt);
    const historyId = await change(butt, { roofAreaM2: 6 }, { [butt.id]: 150 });
    // The estimate takes the 40 litres of this morning off again.
    const now = { capacityL: 200, levelL: 190, ...seenNow };
    expect((await stored(butt)).butt).toEqual({ ...now, roofAreaM2: 6 });
    await repo.undo({ historyId: historyId as number });
    expect((await stored(butt)).butt).toEqual({ ...old, roofStructureId: shed.id });
    expect(await db.taskStates.count()).toBe(0);
  });

  it('changes the share of the others on that roof from now on', async () => {
    const [shed, greenhouse] = [await aShed(), await add({ name: 'G', kind: 'greenhouse' })];
    const butt = await aButt({ ...old, roofStructureId: shed.id });
    const beside = await aButt({ ...old, roofStructureId: shed.id });
    const there = await aButt({ ...old, roofStructureId: greenhouse.id });
    const alone = await aButt(old);
    const litres = [butt, beside, there, alone].map(({ id }, i) => [id, 120 + i]);
    await change(butt, { roofStructureId: greenhouse.id }, Object.fromEntries(litres));
    const levels = [butt, beside, there, alone].map(async (b) => (await stored(b)).butt);
    expect(await Promise.all(levels)).toEqual([
      { ...old, ...seenNow, levelL: 120, roofStructureId: greenhouse.id },
      { ...old, ...seenNow, levelL: 121, roofStructureId: shed.id },
      { ...old, ...seenNow, levelL: 122, roofStructureId: greenhouse.id },
      old,
    ]);
  });

  it('is not asked again once the user fills it', async () => {
    const butt = await aButt({ ...old, roofStructureId: 'shed' });
    await change(butt, {}, {});
    expect((await stored(butt)).butt).toEqual(old);
    const answers = async () =>
      (await db.taskStates.toArray()).map(({ taskKey, state }) => [taskKey, state]);
    expect(await answers()).toEqual([[linkKey(butt.id), 'dismissed']]);
    await change(butt, { roofStructureId: 'shed' }, {});
    await change(butt, {}, {});
    expect(await answers()).toHaveLength(1);
  });
});

it('notes how full a butt looks, on top of what was taken out that day', async () => {
  const butt = await aButt({ capacityL: 200, levelL: 20, levelAt: '2026-06-01' });
  await pour(butt);
  const historyId = await noteLevel(butt, 0.5, NOW);
  // The estimate takes the day's 40 litres off again.
  expect((await stored(butt)).butt).toMatchObject({ levelL: 140, ...seenNow });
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
