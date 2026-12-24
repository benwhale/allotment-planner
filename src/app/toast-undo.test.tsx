import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { db, repo } from '../db';
import { aPlot } from '../test/db';
import { Toaster } from '../ui/Toast';
import { toastUndo } from './shell';

afterEach(() => act(() => Promise.all(db.tables.map((t) => t.clear()))).then(() => undefined));

it('says what the app chose, and offers to take it back or to choose again', async () => {
  const { historyId } = await repo.add('plots', aPlot());
  const choose = vi.fn();
  render(<Toaster />);
  const watered = () =>
    act(() =>
      toastUndo('Watered Bed 3', historyId, {
        detail: 'A good soak, about 40 litres',
        otherAction: { label: 'Change amount', run: choose },
      }),
    );

  watered();
  expect(await screen.findByText('A good soak, about 40 litres')).toBeTruthy();
  fireEvent.click(screen.getByText('Change amount'));
  expect(choose).toHaveBeenCalledOnce();
  await waitFor(() => expect(screen.queryByText('Watered Bed 3')).toBeNull());

  watered();
  fireEvent.click(await screen.findByText('Undo'));
  await waitFor(async () => {
    const [plot] = await db.plots.toArray();
    expect(plot?.deletedAt).not.toBeNull();
  });
  expect(choose).toHaveBeenCalledOnce();
});
