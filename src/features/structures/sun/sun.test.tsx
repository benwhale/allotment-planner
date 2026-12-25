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
import { type Scene, type SceneNode, useMapStore } from '@/map';
import { aBed, aPlot } from '@/test/db';
import { chooseSun } from './choice';
import { useSunNodes } from './layer';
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
    await screen.findByText(/^On a clear day in June it gets about \d+ hours of sun/),
  ).toBeTruthy();
  const things = within(screen.getByRole('list', { name: 'What stands in the way' }));
  expect(things.getByRole('button').textContent).toMatch(
    /^Tall fenceAbout \d+ hours in June.* and \d+ in March$/,
  );
  const months = within(screen.getByRole('list', { name: 'Sun on Bed 2 in each month' }));
  expect(months.getAllByRole('listitem')).toHaveLength(12);
});

it('lists the crops that do not mind part shade, but none that stay for years', async () => {
  await repo.update('areas', fence, { heightCm: 800 });
  showBed(shaded);
  expect(
    await screen.findByText(/about [345] hours of sun, which counts as part shade\.$/),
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
  expect(await screen.findByText(/counts as part shade\.$/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Crops for part shade' })).toBeNull();
});

it('has little to say about an open bed', async () => {
  showBed(open);
  expect(
    await screen.findByText(/counts as full sun\. Nothing on your plan shades it\.$/),
  ).toBeTruthy();
  expect(screen.queryByRole('list')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
});

it('says in its key what the layer shows, for the month of the map once it has one', async () => {
  render(<SunLegend />, { wrapper: MemoryRouter });
  expect(screen.getByText('Hours on a clear day in')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'June' })).toBeTruthy();
  expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
    '6 or more',
    '3 to 6',
    'under 3',
  ]);
  act(() => chooseSun({ month: 3, hour: 15 }));
  expect(screen.getByText('Shadows at 15:00 in')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'March' })).toBeTruthy();
  expect(screen.queryByRole('listitem')).toBeNull(); // no bed has a colour then
  act(() => chooseSun({ month: 12, hour: 18 }));
  expect(await screen.findByText('The sun is down at 18:00 in')).toBeTruthy();
  act(() => useMapStore.getState().setDate('2026-09-10'));
  expect(screen.getByRole('button', { name: 'September' })).toBeTruthy();
});

it('paints each bed by its sun with the hours on its plate, or draws where the shadows fall', async () => {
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
  const shadows = node('sun:shadows');
  const { container } = render(
    <svg aria-hidden>{shadows?.type === 'custom' && shadows.content}</svg>,
  );
  const [thin, dense] = [...container.querySelectorAll('g > path')].map((p) => p.getAttribute('d'));
  expect(thin).toBe('');
  expect(dense).toMatch(/^M0 2110L3000 2110L3000 2120L0 2120Z/); // from the foot of the fence
  expect(node(`bed:${open}`)).toBeUndefined();
  expect(node(`bed:${open}:label`)).toMatchObject({ text: 'Bed' });
  expect(node(`bed:${open}:label`)).not.toHaveProperty('moisture');
});
