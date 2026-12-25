import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useMapStore } from '@/map';
import { switchGrid, useKeptGrid } from './use-grid';

const hasGrid = () => useMapStore.getState().hasGrid;
/** As when the app is opened again. */
const reopen = () => {
  useMapStore.setState(useMapStore.getInitialState(), true);
  renderHook(useKeptGrid);
};

beforeEach(() => localStorage.clear());

it('is there until it is taken off, and then it stays off on this device', () => {
  reopen();
  expect(hasGrid()).toBe(true);
  switchGrid(false);
  expect(hasGrid()).toBe(false);
  reopen();
  expect(hasGrid()).toBe(false);
  switchGrid(true);
  reopen();
  expect(hasGrid()).toBe(true);
  expect(localStorage).toHaveLength(0);
});

it('is remembered until the app is closed where storage is blocked', () => {
  for (const use of ['getItem', 'setItem', 'removeItem'] as const) {
    vi.spyOn(Storage.prototype, use).mockImplementation(() => {
      throw new Error('blocked');
    });
  }
  reopen();
  expect(hasGrid()).toBe(true);
  switchGrid(false);
  expect(hasGrid()).toBe(false);
  // As when the tab is opened again.
  renderHook(useKeptGrid);
  expect(hasGrid()).toBe(false);
  switchGrid(true);
  renderHook(useKeptGrid);
  expect(hasGrid()).toBe(true);
  vi.restoreAllMocks();
});
