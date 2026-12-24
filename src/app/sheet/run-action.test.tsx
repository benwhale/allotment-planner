import { act, renderHook } from '@testing-library/react';
import { Droplets } from 'lucide-react';
import { HashRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import type { MapTarget, SheetAction } from '../extensions';
import { useRunAction } from './run-action';

const bed: MapTarget = { kind: 'bed', id: '1' };
const watered = { id: 'water', order: 10, appliesTo: 'bed', label: 'Watered', icon: Droplets };

it('acts at once, and lets the action open its own choices', async () => {
  window.history.replaceState(null, '', '#/plot/bed/1');
  const run = vi.fn();
  const action = { ...watered, run, Component: () => null } as SheetAction;
  const { result } = renderHook(() => useRunAction(), { wrapper: HashRouter });

  await act(() => result.current(action, bed));
  expect(run).toHaveBeenCalledWith({
    target: bed,
    today: expect.stringMatching(/^\d{4}-\d\d-\d\d$/),
    choose: expect.any(Function),
  });
  expect(window.location.hash).toBe('#/plot/bed/1');
  act(() => run.mock.calls[0]?.[0].choose());
  expect(window.location.hash).toBe('#/plot/bed/1?do=water');
});

it('passes on a failure for the shell to report', async () => {
  const run = () => {
    throw new Error('Full');
  };
  const action = { ...watered, run } as SheetAction;
  const { result } = renderHook(() => useRunAction(), { wrapper: HashRouter });
  await expect(result.current(action, bed)).rejects.toThrow('Full');
});
