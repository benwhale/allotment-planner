import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { db, type Layout, readLayout, repo } from '@/db';
import { type Scene, type SceneNode, shapePath, useMapStore } from '@/map';
import { aBed, aPlot } from '@/test/db';
import { chooseSun } from './choice';
import { useSunNodes } from './layer';
import { useSunLines } from './lines';
import { SunLegend } from './SunLegend';
import { SunSection } from './SunSection';

let [plotId, open, shaded, fence] = ['', '', '', ''];

/** North is up. One bed has a tall fence along its south, and the other lies far from it. */
beforeEach(async () => {
  await act(() => Promise.all(db.tables.map((table) => table.clear())));
  plotId = (await repo.add('plots', aPlot({ widthCm: 3000, heightCm: 3000 }))).result.id;
  const bed = (name: string, y: number) =>
    aBed(plotId, { name, shape: { type: 'rect', x: 1000, y, w: 300, h: 100 } });
  open = (await repo.add('beds', bed('Bed 1', 100))).result.id;
  shaded = (await repo.add('beds', bed('Bed 2', 2000))).result.id;
  const tall = { plotId, name: 'Tall fence', kind: 'fence', z: 0, heightCm: 250 } as const;
  const shape = { type: 'rect', x: 0, y: 2110, w: 3000, h: 10 } as const;
  fence = (await repo.add('areas', { ...tall, shape })).result.id;
});
afterEach(() => {
  cleanup();
  act(() => {
    chooseSun({ month: 6, hour: null });
    useMapStore.getState().setDate(null);
  });
});

const showBed = (id: string) =>
  render(<SunSection target={{ kind: 'bed', id }} />, { wrapper: MemoryRouter });

it('tells how much sun a bed gets, through the year, and what stands in the way', async () => {
  showBed(shaded);
  expect(
    await screen.findByText(
      /^On a clear day in June it gets about \d+ hours of sun, which counts as .+\. In December it gets less than an hour\.$/,
    ),
  ).toBeTruthy();
  const things = within(screen.getByRole('list', { name: 'What stands in the way' }));
  expect(things.getByRole('button').textContent).toMatch(
    /^Tall fenceAbout \d+ hours in June.* and \d+ in March$/,
  );
  const months = within(screen.getByRole('list', { name: 'Sun on Bed 2 in each month' }));
  expect(months.getAllByRole('listitem')).toHaveLength(12);
});

it('tells of the low sun that a bed misses in winter, however open it is in June', async () => {
  const low = { plotId, name: 'Low fence', kind: 'fence', z: 0, heightCm: 180 } as const;
  await repo.add('areas', { ...low, shape: { type: 'rect', x: 0, y: 700, w: 3000, h: 10 } });
  showBed(open);
  expect(
    await screen.findByText(/counts as full sun\. In December it gets less than an hour\.$/),
  ).toBeTruthy();
  expect(screen.getByRole('list', { name: 'Sun on Bed 1 in each month' })).toBeTruthy();
  const things = within(screen.getByRole('list', { name: 'What stands in the way' }));
  expect(things.getByRole('button').textContent).toMatch(
    /^Low fenceFrom \w+ to \w+, up to \d hours a day/,
  );
});

it('says when things shade a bed at the same time, because their hours do not add up then', async () => {
  const note = /^Some of these shade it at the same time/;
  showBed(shaded);
  expect(await screen.findByRole('list', { name: 'What stands in the way' })).toBeTruthy();
  expect(screen.queryByText(note)).toBeNull();
  const second = { plotId, name: 'Second fence', kind: 'fence', z: 0, heightCm: 250 } as const;
  await repo.add('areas', { ...second, shape: { type: 'rect', x: 0, y: 2125, w: 3000, h: 10 } });
  expect(await screen.findByText(note)).toBeTruthy();
});

it('tells what the estimate rests on', async () => {
  showBed(open);
  const note = await screen.findByText(/^An estimate for level ground/);
  expect(note.textContent).toMatch(
    /an average over the bed.*by north as the map shows it.*Low sun.*is not counted/,
  );
  expect(note.textContent).toMatch(/it goes by the middle of England\.$/);
  expect(note.textContent).not.toContain('A tree is taken');
  await repo.update('plots', plotId, {
    location: { lat: 50, lon: 0, label: 'A made-up place', timezone: 'Europe/London' },
  });
  expect(await screen.findByText(/what stands outside the plot\.$/)).toBeTruthy();
  // A tree that shades it has a stem as short as that of a bush, for all that the app knows.
  await repo.add('trees', {
    plotId,
    name: 'Apple',
    x: 1150,
    y: 350,
    canopyRadiusCm: 200,
    heightCm: 350,
    evergreen: false,
  });
  expect(await screen.findByText(/A tree is taken to have leaves from 75 cm up\./)).toBeTruthy();
});

it('lists the crops that do not mind part shade, but none that stay for years', async () => {
  await repo.update('areas', fence, { heightCm: 800 });
  showBed(shaded);
  expect(
    await screen.findByText(/about [345] hours of sun, which counts as part shade\. /),
  ).toBeTruthy();
  fireEvent.click(await screen.findByRole('button', { name: 'Crops for part shade' }));
  const crops = within(screen.getByRole('list', { name: 'Crops for part shade' }));
  expect(crops.getByRole('button', { name: /^Spinach/ })).toBeTruthy();
  expect(crops.queryByRole('button', { name: /^Redcurrant/ })).toBeNull();
  expect(crops.queryByRole('button', { name: /^Courgette/ })).toBeNull();

  // A bed for what stays is planned by other means.
  cleanup();
  await repo.update('beds', shaded, { use: 'perennial' });
  showBed(shaded);
  expect(await screen.findByText(/counts as part shade\. /)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Crops for part shade' })).toBeNull();
});

it('has little to say about an open bed', async () => {
  showBed(open);
  expect(
    await screen.findByText(
      /counts as full sun\. In December it gets about 4 hours\. Nothing on your plan shades it\.$/,
    ),
  ).toBeTruthy();
  expect(screen.queryByRole('list')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
});

it('says in its key what the layer shows, for the month of the map once it has one', async () => {
  const monthButton = (month: string) =>
    screen.getByRole('button', { name: `${month}, change the month or the time of day` });
  const inks = () => screen.queryAllByRole('listitem').map((li) => li.textContent);
  render(<SunLegend />, { wrapper: MemoryRouter });
  expect(await screen.findByText('Hours on a clear day in')).toBeTruthy();
  expect(monthButton('June').textContent).toBe('June');
  expect(inks()).toEqual(['6 or more', '3 to 6', 'under 3']);
  act(() => chooseSun({ month: 3, hour: 15 }));
  expect(screen.getByText('Shadows at 15:00 in')).toBeTruthy();
  expect(monthButton('March')).toBeTruthy();
  expect(inks()).toEqual(['sun', 'shade']);
  await repo.add('trees', {
    plotId,
    name: 'Apple',
    x: 2000,
    y: 1000,
    canopyRadiusCm: 200,
    heightCm: 350,
    evergreen: false,
  });
  expect(await screen.findByText('some sun')).toBeTruthy();
  act(() => chooseSun({ month: 6 }));
  expect(inks()).toEqual(['sun', 'shade']); // it is in leaf
  act(() => chooseSun({ month: 12, hour: 18 }));
  expect(await screen.findByText('The sun is down at 18:00 in')).toBeTruthy();
  expect(inks()).toEqual([]);
  act(() => useMapStore.getState().setDate('2026-09-10'));
  expect(monthButton('September')).toBeTruthy();
});

it('says the same in the list of the plot, with the sunniest bed first', async () => {
  const layout = (await readLayout()) as Layout;
  const { result } = renderHook(() => useSunLines(layout));
  const words = () => result.current.map((line) => [line.bedId, line.words]);
  act(() => chooseSun({ month: 3 }));
  expect(words()).toEqual([
    [open, 'Full sun, about 9 hours on a clear day in March'],
    [shaded, 'Shade, less than an hour on a clear day in March'],
  ]);
  act(() => chooseSun({ hour: 12 }));
  expect(words()).toEqual([
    [open, 'In the sun at 12:00 in March'],
    [shaded, 'In shade at 12:00 in March'],
  ]);
  act(() => chooseSun({ month: 12, hour: 18 }));
  expect(words()[0]).toEqual([open, 'In shade at 18:00 in December']);
});

it('asks for beds first on a plot that has none', async () => {
  await db.beds.clear();
  render(<SunLegend />, { wrapper: MemoryRouter });
  expect(await screen.findByText(/^Draw your beds first\./)).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});

it('paints each bed by its sun with the hours on its plate, or by its shadows at a time of day', async () => {
  const layout = (await readLayout()) as Layout;
  const plate = (id: string): SceneNode => ({
    key: `bed:${id}:label`,
    band: 'labels',
    type: 'label',
    text: 'Bed',
    within: { type: 'rect', x: 0, y: 0, w: 300, h: 100 },
    moisture: 'soon',
  });
  const scene = { layout, nodes: [open, shaded].map(plate) } as unknown as Scene;
  const { result } = renderHook(() => useSunNodes(scene));
  const node = (key: string) => result.current.find((n) => n.key === key);
  expect(node(`bed:${open}`)).toMatchObject({ fill: 'var(--sun-full)' });
  const said = { text: '14 h', spoken: 'about 14 hours of sun' };
  expect(node(`bed:${open}:label`)).toMatchObject(said);
  // The state of its water has gone from the plate.
  expect(node(`bed:${open}:label`)).not.toHaveProperty('moisture');
  act(() => chooseSun({ month: 3 }));
  expect(node(`bed:${open}`)).toMatchObject({ fill: 'var(--sun-full)' });
  expect(node(`bed:${shaded}`)).toMatchObject({ fill: 'var(--sun-shade)' });

  act(() => chooseSun({ hour: 12 }));
  // The same shadows lie on the ground, and on the beds, which are in the colour of the sun.
  const soilOf = (id: string) => {
    const soil = node(`bed:${id}`);
    return soil?.type === 'shape' ? shapePath(soil.shape) : '';
  };
  for (const [key, inside] of [
    ['sun:ground', shapePath({ type: 'rect', x: 0, y: 0, w: 3000, h: 3000 })],
    ['sun:beds', soilOf(open) + soilOf(shaded)],
  ] as const) {
    const shadows = node(key);
    const { container, unmount } = render(
      <svg aria-hidden>{shadows?.type === 'custom' && shadows.content}</svg>,
    );
    const pathsOf = (selector: string) =>
      [...container.querySelectorAll(selector)].map((p) => p.getAttribute('d'));
    const [thin, dense] = pathsOf('g > path');
    expect(thin).toBe('');
    expect(dense).toMatch(/^M0 2110L3000 2110L3000 2120L0 2120Z/); // from the foot of the fence
    expect(pathsOf('clipPath > path')).toEqual([inside]);
    unmount();
  }
  expect(node(`bed:${shaded}`)).toMatchObject({ fill: 'var(--sun-full)' });
  // The names stay, and what the colours show is said after them.
  expect(node(`bed:${open}:label`)).toMatchObject({ text: 'Bed', spoken: 'in the sun' });
  expect(node(`bed:${shaded}:label`)).toMatchObject({ text: 'Bed', spoken: 'in shade' });
  expect(node(`bed:${open}:label`)).not.toHaveProperty('moisture');

  act(() => chooseSun({ month: 12, hour: 18 }));
  expect(node(`bed:${open}`)).toMatchObject({ fill: 'var(--sun-shade)' });
  expect(node(`bed:${open}:label`)).toMatchObject({ spoken: 'in shade' });
  expect(node('sun:beds')).toBeUndefined();
});
