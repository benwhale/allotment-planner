import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { localKey } from '@/env';
import { useMapStore } from '@/map';
import { switchGrid, switchNames, useKeptMarks } from './use-marks';

const grid = () => useMapStore.getState().hasGrid;
/** As when the app is opened again. */
const reopen = () => {
  useMapStore.setState(useMapStore.getInitialState(), true);
  renderHook(useKeptMarks);
};

beforeEach(() => localStorage.clear());

it('is there until it is taken off, and then it stays off on this device', () => {
  reopen();
  expect(grid()).toBe(true);
  switchGrid(false);
  expect(grid()).toBe(false);
  reopen();
  expect(grid()).toBe(false);
  switchGrid(true);
  reopen();
  expect(grid()).toBe(true);
  expect(localStorage).toHaveLength(0);
});

it('is on for whoever chose how fine it is in an older version', () => {
  localStorage.setItem(localKey('map-grid'), '10');
  reopen();
  expect(grid()).toBe(true);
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
  expect(grid()).toBe(true);
  switchGrid(false);
  expect(grid()).toBe(false);
  // As when the tab is opened again.
  renderHook(useKeptMarks);
  expect(grid()).toBe(false);
  switchGrid(true);
  renderHook(useKeptMarks);
  expect(grid()).toBe(true);
  vi.restoreAllMocks();
});
