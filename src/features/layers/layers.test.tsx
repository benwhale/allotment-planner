import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, type Layout, readLayout, repo } from '@/db';
import type { Bed, New, Planting } from '@/domain/types';
import { buildScene, type MapLayer, type Scene, type SceneNode, useMapStore } from '@/map';
import { aBed, aPlot } from '@/test/db';
import { mapLayers } from './extensions';

const today = '2026-06-15';
let plotId = '';
let layout: Layout;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${today}T12:00:00Z`) });
  await act(() => Promise.all(db.tables.map((table) => table.clear())));
  plotId = (await repo.add('plots', aPlot())).result.id;
});
afterEach(() => {
  cleanup();
  act(() => {
    useMapStore.getState().setDate(null);
    useMapStore.getState().setTurn(0);
  });
  vi.useRealTimers();
});

/** Side by side, 3 m wide and 1.2 m deep. */
async function makeBeds(...beds: Partial<New<Bed>>[]): Promise<string[]> {
  const ids = [];
  for (const [i, over] of beds.entries()) {
    const shape = { type: 'rect', x: i * 320, y: 0, w: 300, h: 120 } as const;
    ids.push(
      (await repo.add('beds', aBed(plotId, { name: `Bed ${i + 1}`, shape, ...over }))).result.id,
    );
  }
  layout = (await readLayout()) as Layout;
  return ids;
}

const grew = (bedId: string, cropId: string, actual: Planting['actual'], over = {}) =>
  repo.add('plantings', {
    plotId,
    bedId,
    cropId,
    methodId: 'direct-sow',
    layout: 'rows',
    seasonYear: Number(Object.values(actual)[0]?.slice(0, 4)),
    plan: {},
    actual,
    seed: 1,
    ...over,
  });

const layerOf = (id: string): MapLayer => {
  const layer = mapLayers.find((l) => l.id === id);
  if (!layer) throw new Error(`No ${id}`);
  return layer;
};

const wrapper = MemoryRouter;

/** What a layer puts on the map, once it has read what it needs. */
async function nodesOf(id: string, date = today) {
  const { useNodes } = layerOf(id);
  const { nodes } = buildScene({ layout, date, crops: layerOf(id).crops ?? 'none' });
  const scene = { layout, nodes, date } as unknown as Scene;
  act(() => useMapStore.getState().setDate(date));
  const { result } = renderHook(() => useNodes(scene), { wrapper });
  await vi.waitFor(() => expect(result.current).not.toHaveLength(0));
  const keys = result.current.map(({ key }) => key);
  expect(keys, 'no two nodes share a key').toHaveLength(new Set(keys).size);
  return (key: string): SceneNode | undefined => result.current.find((n) => n.key === key);
}

const keyOf = async (id: string) => {
  const Legend = layerOf(id).Legend ?? (() => null);
  const { container } = render(<Legend />, { wrapper });
  await vi.waitFor(() => expect(container.textContent).not.toBe(''));
  return screen.queryAllByRole('listitem').map((li) => li.textContent);
};

const linesOf = async (id: string) => {
  const useLines = layerOf(id).useLines ?? (() => []);
  const { result } = renderHook(() => useLines(layout, today), { wrapper });
  await vi.waitFor(() => expect(result.current).toBeDefined());
  return result.current?.map(({ bedId, words }) => [
    layout.beds.find((bed) => bed.id === bedId)?.name,
    words,
  ]);
};

it('has a key and a list in words for every layer', () => {
  for (const { label, Legend, useLines } of mapLayers) {
    expect([label, typeof Legend, typeof useLines]).toEqual([label, 'function', 'function']);
  }
});

describe('Rotation', () => {
  it('paints the family of the season, and hangs the one before at the foot of the bed', async () => {
    const [one = '', two = '', three = '', four = ''] = await makeBeds({}, {}, {}, {});
    await grew(one, 'broad-bean', { sowDirect: '2025-03-15', clear: '2025-08-10' });
    await grew(one, 'carrot', { sowDirect: '2026-04-20' });
    await grew(two, 'onion', { plantOut: '2025-03-25', clear: '2025-08-10' });
    const half = (x: number) => ({ region: { type: 'rect', x, y: 0, w: 150, h: 120 } });
    await grew(three, 'onion', { plantOut: '2026-03-25' }, half(0));
    await grew(three, 'carrot', { sowDirect: '2026-04-20' }, half(150));
    const node = await nodesOf('rotation');

    expect(node(`bed:${one}`)).toMatchObject({ fill: 'var(--rot-umbellifer)' });
    expect(node(`bed:${one}:label`)).toMatchObject({
      text: 'Carrot family',
      short: 'R',
      spoken: 'Carrot family in 2026. Legumes in 2025',
      cornerPx: { w: expect.any(Number), h: expect.any(Number) },
    });
    expect(node(`rotation:${one}:before`)).toMatchObject({ type: 'mark', at: { x: 295, y: 115 } });

    // One with nothing now keeps its name, and is said to have had something.
    expect(node(`bed:${two}`)).toMatchObject({ fill: 'var(--map-plate)' });
    expect(node(`bed:${two}:label`)).toMatchObject({ text: 'Bed 2', spoken: 'Alliums in 2025' });
    expect(node(`rotation:${two}:before`)).toBeDefined();

    // Two at once are side by side along the bed.
    expect(node(`bed:${three}`)).toMatchObject({ fill: 'var(--rot-allium)' });
    expect(node(`rotation:${three}`)).toMatchObject({ band: 'beds', type: 'custom' });
    expect(node(`bed:${three}:label`)).toMatchObject({
      text: 'Alliums, Carrot family',
      short: 'A R',
      shortest: 'A',
    });
    expect(node(`rotation:${three}:before`)).toBeUndefined();
    expect(node(`bed:${four}:label`)).toMatchObject({ spoken: 'Nothing written down' });

    expect(await keyOf('rotation')).toEqual([
      'AThis season',
      'LThe season before',
      'AAlliums',
      'RCarrot family',
      'LLegumes', // only on a label
    ]);
    expect(await linesOf('rotation')).toEqual([
      ['Bed 1', 'Carrot family in 2026. Legumes in 2025'],
      ['Bed 2', 'Alliums in 2025'],
      ['Bed 3', 'Alliums, Carrot family in 2026'],
      ['Bed 4', 'Nothing written down'],
    ]);
  });

  it('hangs it on the right as the map is seen, whichever way it is turned', async () => {
    const [one = ''] = await makeBeds({});
    await grew(one, 'broad-bean', { sowDirect: '2025-03-15', clear: '2025-08-10' });
    const at = async (turn: 0 | 90 | 180 | 270) => {
      act(() => useMapStore.getState().setTurn(turn));
      const node = await nodesOf('rotation');
      return node(`rotation:${one}:before`);
    };
    // Clockwise by a quarter, the right of the bed is at its foot, and its top at the right.
    expect(await at(90)).toMatchObject({ at: { x: 295, y: 5 } });
    expect(await at(180)).toMatchObject({ at: { x: 5, y: 5 } });
    expect(await at(270)).toMatchObject({ at: { x: 5, y: 115 } });
  });

  it('has a green manure that nobody logged as dug in only until crops took its ground', async () => {
    const [one = ''] = await makeBeds({});
    await repo.add('amendments', { bedId: one, kind: 'green-manure-sown', date: '2025-09-10' });
    await grew(one, 'potato-maincrop', { plantOut: '2026-04-15' }, { methodId: 'tubers' });
    const words = async (date: string) => (await nodesOf('rotation', date))(`bed:${one}:label`);
    // The season has both, until the crop goes in.
    expect(await words('2026-02-15')).toMatchObject({
      spoken: 'Green manure, Potato family in 2026',
    });
    expect(await words(today)).toMatchObject({
      text: 'Potato family',
      spoken: 'Potato family in 2026. Green manure in 2025',
    });
    expect(await words('2028-06-15')).toMatchObject({ text: 'Bed 1' });
  });

  it('has it gone with the crop that followed, also when the bed was dug over after that', async () => {
    const [one = ''] = await makeBeds({});
    await repo.add('amendments', { bedId: one, kind: 'green-manure-sown', date: '2024-09-10' });
    const inAndOut = { plantOut: '2025-04-15', clear: '2025-09-10' };
    await grew(one, 'potato-maincrop', inAndOut, { methodId: 'tubers' });
    await repo.add('amendments', { bedId: one, kind: 'dug', date: '2025-11-20' });
    expect(await linesOf('rotation')).toEqual([['Bed 1', 'Potato family in 2025']]);
    expect(await linesOf('soil')).toEqual([['Bed 1', 'Nothing added in the past year']]);
  });

  it('has perennials in a bed of trees, and goes by the date of the map', async () => {
    const [one = '', two = ''] = await makeBeds({}, {});
    await repo.add('trees', {
      plotId,
      name: 'Apple',
      x: 150,
      y: 60,
      canopyRadiusCm: 100,
      heightCm: 350,
      evergreen: false,
    });
    await grew(two, 'carrot', { sowDirect: '2026-04-20', clear: '2026-09-20' });
    layout = (await readLayout()) as Layout;
    const node = await nodesOf('rotation', '2027-05-01');
    expect(node(`bed:${one}:label`)).toMatchObject({ text: 'Perennials' });
    expect(node(`bed:${two}:label`)).toMatchObject({ spoken: 'Carrot family in 2026' });
    expect(await keyOf('rotation')).toEqual([
      'PThis season',
      'RThe season before',
      'PPerennials',
      'RCarrot family',
    ]);
  });

  it('says what to do on a plot with no history', async () => {
    await makeBeds({});
    expect(await keyOf('rotation')).toEqual([]);
    expect(
      screen.getByText(/^Nothing is written down yet\. Tap a bed and then Rotation/),
    ).toBeTruthy();
  });
});

describe('Soil', () => {
  it('says what went on each bed last, and when', async () => {
    const [one = '', two = ''] = await makeBeds({}, {});
    await repo.add('amendments', { bedId: one, kind: 'manure', date: '2025-11-20' });
    const node = await nodesOf('soil');
    expect(node(`bed:${one}`)).toMatchObject({ fill: 'var(--soil-manure)' });
    expect(node(`bed:${one}:label`)).toMatchObject({
      text: "Manure Nov '25",
      short: "M Nov '25",
      shortest: 'M',
      spoken: "Manured Nov '25",
    });
    expect(node(`bed:${two}`)).toMatchObject({ fill: 'var(--map-plate)' });
    expect(node(`bed:${two}:label`)).toMatchObject({ text: 'Bed 2' });
    expect(await keyOf('soil')).toEqual(['MManure', 'None in the past year']);
    // The one that has had nothing comes first.
    expect(await linesOf('soil')).toEqual([
      ['Bed 2', 'Nothing added in the past year'],
      ['Bed 1', "Manured Nov '25"],
    ]);
  });
});

describe('Harvest', () => {
  it('says when there is something to pick in each bed, the first at the top of the list', async () => {
    const [one = '', two = '', three = ''] = await makeBeds({}, {}, {});
    await grew(one, 'parsnip', { sowDirect: '2026-04-10' });
    await grew(two, 'lettuce-hearting', { sowDirect: '2026-04-05' });
    const node = await nodesOf('harvest');
    expect(node(`bed:${one}`)).toMatchObject({ fill: 'var(--pick-later)' });
    expect(node(`bed:${one}:label`)).toMatchObject({
      text: expect.stringMatching(/^(Sep|Oct|Nov)$/),
      spoken: expect.stringMatching(/^Parsnips from /),
    });
    expect(node(`bed:${two}`)).toMatchObject({ fill: 'var(--pick-now)' });
    expect(node(`bed:${two}:label`)).toMatchObject({ text: 'Now' });
    expect(node(`bed:${three}`)).toMatchObject({ fill: 'var(--map-plate)' });
    expect(await keyOf('harvest')).toEqual(['Now', 'Later', 'Nothing to pick']);
    expect((await linesOf('harvest'))?.map(([name]) => name)).toEqual(['Bed 2', 'Bed 1', 'Bed 3']);
  });
});

describe('Gaps', () => {
  it('marks out the free ground of a bed for crops, with a plate of its own', async () => {
    const [one = '', two = '', three = ''] = await makeBeds({}, {}, { use: 'perennial' });
    const region = { type: 'rect', x: 0, y: 0, w: 150, h: 120 };
    await grew(two, 'parsnip', { sowDirect: '2026-04-10' }, { region });
    const node = await nodesOf('gaps');
    expect(node(`bed:${one}:empty`)).toMatchObject({ fill: 'var(--map-plate)' });
    expect(node(`bed:${one}:label`)).toMatchObject({
      text: 'Free',
      spoken: 'Free, and nothing is planned',
    });
    const free = { type: 'rect', x: 470, y: 0, w: 150, h: 120 };
    expect(node(`bed:${two}:empty`)).toMatchObject({ shape: free });
    expect(node(`bed:${two}:label`)).toMatchObject({ text: 'Free', within: free });
    // What is kept for something else has its name and no more.
    expect(node(`bed:${three}:empty`)).toBeUndefined();
    expect(node(`bed:${three}:label`)).toMatchObject({ text: 'Bed 3' });
    expect(await keyOf('gaps')).toEqual(['Free, and for how long', '2 beds']);
    expect((await linesOf('gaps'))?.map(([name]) => name)).toEqual(['Bed 1', 'Bed 2']);
  });
});

describe('Moisture', () => {
  it('says what it needs before it can tell anything', async () => {
    await makeBeds({});
    expect(await keyOf('moisture')).toEqual([]);
    expect(screen.getByText('Add your plot’s location in Settings to see this.')).toBeTruthy();
    expect(await linesOf('moisture')).toEqual([['Bed 1', 'Not known']]);
  });
});
