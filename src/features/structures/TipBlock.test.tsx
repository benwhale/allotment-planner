import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { SheetProps } from '@/app/extensions';
import { db, type NewRecord, repo } from '@/db';
import { useMapStore } from '@/map';
import { aBed, aPlot } from '@/test/db';
import { useOwnPlace } from './places';
import { RoofSection } from './RoofSection';
import { SizeSection } from './SizeSection';

let plotId = '';

/** A bed, and a shed two metres away from it. */
beforeEach(async () => {
  await act(() => Promise.all(db.tables.map((table) => table.clear())));
  plotId = (await repo.add('plots', aPlot({ widthCm: 2000 }))).result.id;
  await repo.add('beds', aBed(plotId));
});
afterEach(() => {
  cleanup();
  useMapStore.getState().select(null);
});

const add = async (over: Partial<NewRecord<'structures'>>) => {
  const shape = { type: 'rect', x: 500, y: 0, w: 300, h: 240 } as const;
  const shed = { plotId, name: 'Shed', kind: 'shed', z: 0, shape } as const;
  return (await repo.add('structures', { ...shed, ...over })).result.id;
};
/** Behind the shed, as seen from the bed. */
const aButtBehind = (roofStructureId: string) =>
  add({
    name: 'Water butt',
    kind: 'waterbutt',
    shape: { type: 'circle', cx: 840, cy: 120, r: 34 },
    butt: { capacityL: 200, levelL: 100, levelAt: '2026-06-01', roofStructureId },
  });

const show = (Section: (props: SheetProps) => React.ReactNode, id: string) => {
  const props = { target: { kind: 'structure', id } } as SheetProps;
  return render(<Section {...props} />, { wrapper: MemoryRouter });
};
/** As with a wet thumb. */
const pressTwice = async (name: string) => {
  const button = await screen.findByRole('button', { name });
  fireEvent.click(button);
  fireEvent.click(button);
};
const settled = () => act(() => new Promise((done) => setTimeout(done, 50)));

it('puts one butt by the shed, however often its button is pressed', async () => {
  show(RoofSection, await add({}));
  await pressTwice('Put it there');
  await waitFor(async () => expect(await db.structures.count()).toBe(2));
  await settled();
  expect(await db.structures.count()).toBe(2);
});

it('draws no place for a butt that is to stay where it is, but goes on telling the shed', async () => {
  const shed = await add({});
  const butt = await aButtBehind(shed);
  const { result } = renderHook(useOwnPlace, { wrapper: MemoryRouter });
  const select = (id: string) =>
    act(() => useMapStore.getState().select({ kind: 'structure', id }));
  const drawn = () => result.current.map((node) => node.key);
  const ring = `butt-place:butt:move:${butt}`;
  select(butt);
  await waitFor(() => expect(drawn()).toContain(ring));

  show(SizeSection, butt);
  await pressTwice('Leave it there');
  await waitFor(() => expect(drawn()).toEqual([]));
  await settled();
  expect(await db.taskStates.count()).toBe(1);
  select(shed);
  expect(drawn()).toContain(ring);
});
