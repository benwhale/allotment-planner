import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { db, repo, seedIfEmpty } from '.';
import { useLayout, usePlot, useRow, useRowsWhere, useSetting, useUndoState } from './hooks';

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
