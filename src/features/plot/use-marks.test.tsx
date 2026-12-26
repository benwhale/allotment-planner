import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useMapStore } from '@/map';
import { chooseGrid, switchNames, useKeptMarks } from './use-marks';

const grid = () => useMapStore.getState().gridCm;
/** As when the app is opened again. */
const reopen = () => {
  useMapStore.setState(useMapStore.getInitialState(), true);
  renderHook(useKeptMarks);
};

beforeEach(() => localStorage.clear());

it('has a line every metre until it is taken off, and then it stays off on this device', () => {
  reopen();
  expect(grid()).toBe(100);
  chooseGrid(null);
  expect(grid()).toBeNull();
  reopen();
  expect(grid()).toBeNull();
  chooseGrid(100);
  reopen();
  expect(grid()).toBe(100);
  expect(localStorage).toHaveLength(0);
});

it('stays as fine as it was chosen', () => {
  chooseGrid(10);
  reopen();
  expect(grid()).toBe(10);
  chooseGrid(50);
  reopen();
  expect(grid()).toBe(50);
});

it('has no names until they are switched on, and then they stay on this device', () => {
  const hasNames = () => useMapStore.getState().hasNames;
  reopen();
  expect(hasNames()).toBe(false);
  switchNames(true);
  reopen();
  expect(hasNames()).toBe(true);
  switchNames(false);
  reopen();
  expect(hasNames()).toBe(false);
  expect(localStorage).toHaveLength(0);
});

it('is remembered until the app is closed where storage is blocked', () => {
  for (const use of ['getItem', 'setItem', 'removeItem'] as const) {
    vi.spyOn(Storage.prototype, use).mockImplementation(() => {
      throw new Error('blocked');
    });
  }
  reopen();
  expect(grid()).toBe(100);
  chooseGrid(null);
  expect(grid()).toBeNull();
  // As when the tab is opened again.
  renderHook(useKeptMarks);
  expect(grid()).toBeNull();
  chooseGrid(100);
  renderHook(useKeptMarks);
  expect(grid()).toBe(100);
  vi.restoreAllMocks();
});
