import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { aBed, aPlot } from '../test/db';
import { db, repo, seedIfEmpty } from '.';
import {
  readAhead,
  useLayout,
  usePlot,
  useRow,
  useRows,
  useRowsWhere,
  useSetting,
  useUndoState,
} from './hooks';

it('follows the database', async () => {
  const layout = renderHook(() => useLayout());
  await waitFor(() => expect(layout.result.current).toBeNull());
  await act(() => seedIfEmpty(db, repo));
  await waitFor(() => expect(layout.result.current?.beds.length).toBeGreaterThan(5));

  const beds = layout.result.current?.beds ?? [];
  const bed = beds[0];
  if (!bed) throw new Error('No bed');
  const row = renderHook(() => useRow('beds', bed.id));
  const plot = renderHook(() => usePlot());
  const inPlot = renderHook(() => useRowsWhere('beds', 'plotId', bed.plotId));
  const undo = renderHook(() => useUndoState('layout'));
  await waitFor(() => expect(row.result.current?.name).toBe(bed.name));
  await waitFor(() => expect(plot.result.current?.id).toBe(bed.plotId));
  await waitFor(() => expect(inPlot.result.current).toHaveLength(beds.length));
  expect(undo.result.current).toEqual({ canUndo: false, canRedo: false });

  await act(() => repo.remove('beds', bed.id, 'Delete bed', { scope: 'layout' }));
  await waitFor(() => expect(row.result.current).toBeNull());
  await waitFor(() => expect(inPlot.result.current).toHaveLength(beds.length - 1));
  await waitFor(() => expect(undo.result.current.canUndo).toBe(true));

  const theme = renderHook(() => useSetting('theme'));
  await waitFor(() => expect(theme.result.current).toBe('system'));
  await act(() => repo.setSetting('theme', 'dark'));
  await waitFor(() => expect(theme.result.current).toBe('dark'));
});

it('gives everybody who asks for the layout the same answer at the same moment', async () => {
  await act(() => seedIfEmpty(db, repo));
  const pairs: boolean[] = [];
  const both = renderHook(() => {
    const [map, sheet] = [useLayout(), useLayout()];
    pairs.push(map === sheet);
    return map;
  });
  await waitFor(() => expect(both.result.current).toBeTruthy());
  const bed = both.result.current?.beds[0];
  if (!bed) throw new Error('No bed');
  const nameIn = (layout: ReturnType<typeof useLayout>) =>
    layout?.beds.find((b) => b.id === bed.id)?.name;
  await act(() => repo.update('beds', bed.id, { name: 'Long bed' }));
  await waitFor(() => expect(nameIn(both.result.current)).toBe('Long bed'));
  expect(new Set(pairs)).toEqual(new Set([true]));

  // Who asks right after a change does not get the answer from before it.
  both.unmount();
  await repo.update('beds', bed.id, { name: 'Short bed' });
  const names: unknown[] = [];
  const later = renderHook(() => {
    const layout = useLayout();
    names.push(nameIn(layout));
    return layout;
  });
  await waitFor(() => expect(later.result.current).toBeTruthy());
  expect(new Set(names)).toEqual(new Set([undefined, 'Short bed']));
});

it('never shows the last record under a new id', async () => {
  await db.open();
  const { result: made } = await repo.transaction('Add', async (tx) => {
    const plot = await tx.add('plots', aPlot());
    return [
      await tx.add('beds', aBed(plot.id, { name: 'First' })),
      await tx.add('beds', aBed(plot.id, { name: 'Second' })),
    ] as const;
  });
  const [first, second] = made;
  const seen: string[] = [];
  const { result, rerender } = renderHook(
    ({ id }) => {
      const row = useRow('beds', id);
      if (row) seen.push(`${id === first.id ? 'First' : 'Second'} → ${row.name}`);
      return row;
    },
    { initialProps: { id: first.id } },
  );
  await waitFor(() => expect(result.current?.name).toBe('First'));
  act(() => rerender({ id: second.id }));
  await waitFor(() => expect(result.current?.name).toBe('Second'));
  expect(new Set(seen)).toEqual(new Set(['First → First', 'Second → Second']));
});

it('never says that a record is gone when it was added a moment ago', async () => {
  await db.open();
  const { result: plot } = await repo.add('plots', aPlot());
  const { result: old } = await repo.add('beds', aBed(plot.id));
  const seen: unknown[] = [];
  const { result, rerender } = renderHook(
    ({ id }) => {
      const row = useRow('beds', id);
      seen.push(row);
      return row;
    },
    { initialProps: { id: old.id } },
  );
  await waitFor(() => expect(result.current?.id).toBe(old.id));

  const { result: added } = await repo.add('beds', aBed(plot.id, { name: 'New' }));
  act(() => rerender({ id: added.id }));
  expect(result.current).toBeUndefined();
  await waitFor(() => expect(result.current?.name).toBe('New'));
  expect(seen).not.toContain(null);

  act(() => rerender({ id: 'no such bed' }));
  expect(result.current).toBeNull();
});

it('has every answer in the first render of a screen once it has read ahead', async () => {
  await seedIfEmpty(db, repo);
  await readAhead();
  const seen: unknown[][] = [];
  renderHook(() => {
    const bed = useRows('beds')?.[0];
    seen.push([bed, useRow('beds', bed?.id), useLayout(), usePlot(), useSetting('theme')]);
  });
  expect(seen).toHaveLength(1);
  for (const answer of seen[0] ?? []) expect(answer).toBeTruthy();
});
