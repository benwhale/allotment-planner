import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { aBed, aPlot } from '../test/db';
import { db, repo } from '.';
import { useRow } from './hooks';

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
