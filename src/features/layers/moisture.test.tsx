import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import { addDays } from '@/domain/dates';
import type { ISODate } from '@/domain/types';
import type { AdvisedBedWater } from '@/domain/water';
import { buildScene, type Scene, useMapStore } from '@/map';
import { layoutWith } from '@/map/dev/fixtures';
import { aPlot } from '@/test/db';
import { moisture } from './moisture';

const waters = vi.hoisted(() => new Map<string, unknown>());
vi.mock('@/services/water', () => ({ usePlotWater: () => ({ status: 'ready', beds: waters }) }));

const today = '2026-06-15';
const names = ['Good bed', 'Dry bed', 'Bone dry bed', 'Patient bed', 'Empty bed'];
const layout = layoutWith({
  beds: names.map((name, i) => ({
    id: name,
    name,
    shape: { type: 'rect', x: i * 320, y: 0, w: 300, h: 120 },
  })),
});

type Part = Pick<AdvisedBedWater, 'state'> & { action: AdvisedBedWater['advice']['action'] };
/** Three days are known: yesterday, today and tomorrow, when every bed is wet. */
function inWater(bedId: string, { state, action }: Part, isPlanted = true) {
  const series = [-1, 0, 1].map((n) => ({
    date: addDays(today, n),
    state: n === 1 ? 'wet' : state,
    dryness: 0,
  }));
  waters.set(bedId, {
    bedId,
    date: today,
    state,
    series,
    planted: isPlanted,
    advice: { action },
    daysUntilWater: isPlanted ? 3 : null,
    needLitres: 40,
    dryness: 0,
  });
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${today}T12:00:00Z`) });
  await act(() => Promise.all(db.tables.map((table) => table.clear())));
  await repo.add('plots', aPlot());
  waters.clear();
  inWater('Good bed', { state: 'fine', action: 'none' });
  inWater('Dry bed', { state: 'soon', action: 'water' });
  inWater('Bone dry bed', { state: 'today', action: 'water' });
  inWater('Patient bed', { state: 'today', action: 'hold-off' });
  inWater('Empty bed', { state: 'fine', action: 'none' }, false);
});
afterEach(() => {
  cleanup();
  act(() => useMapStore.getState().setDate(null));
  vi.useRealTimers();
});

const wrapper = MemoryRouter;

function Rows() {
  const lines = moisture.useLines?.(layout, today);
  return (
    <ul>
      {lines?.map(({ bedId, words }) => (
        <li key={bedId}>
          {bedId}: {words}
        </li>
      ))}
    </ul>
  );
}

/** The words on every plate, with a drop where the layer asks for water. */
function plates(date: ISODate = today) {
  const { nodes } = buildScene({ layout, date, crops: 'none' });
  const scene = { layout, nodes, date } as unknown as Scene;
  const { result } = renderHook(() => moisture.useNodes(scene), { wrapper });
  return result.current.flatMap((node) =>
    node.type === 'label' ? [node.moisture ? `${node.text} (drop)` : node.text] : [],
  );
}

it('asks for water only where Today does, and calls a bed that can wait for rain dry', () => {
  expect(plates()).toEqual(['Fine', 'Water soon (drop)', 'Water today (drop)', 'Dry', 'Fine']);
});

it('goes by the day of the map, and says how far it can see', async () => {
  const Legend = moisture.Legend ?? (() => null);
  const { container } = render(<Legend />, { wrapper });
  await vi.waitFor(() => expect(container.textContent).toBe('FineDryWater soonWater today'));

  const tomorrow = addDays(today, 1);
  expect(plates(tomorrow)).toEqual(names.map(() => 'Wet'));
  act(() => useMapStore.getState().setDate(tomorrow));
  expect(container.textContent).toBe('Wet');

  // Beds of which nothing is known keep their names.
  const autumn = '2026-09-10';
  expect(plates(autumn)).toEqual(names);
  act(() => useMapStore.getState().setDate(autumn));
  expect(screen.getByText('Only known from 14 Jun to 16 Jun.')).toBeTruthy();
});

it('lists the driest first, with how much they need or how soon', async () => {
  render(<Rows />, { wrapper });
  await screen.findAllByRole('listitem');
  expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
    expect.stringMatching(/^Bone dry bed: Water today about 40 litres/),
    'Patient bed: Dry can wait for rain',
    'Dry bed: Water soon in about 3 days',
    'Good bed: Fine for about 3 days',
    'Empty bed: Fine',
  ]);
});
