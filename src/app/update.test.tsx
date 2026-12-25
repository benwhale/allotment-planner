import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useAppUpdates } from './update';

const { look } = vi.hoisted(() => ({ look: vi.fn(() => Promise.resolve()) }));
vi.mock('virtual:pwa-register', () => ({
  registerSW: (options: { onRegisteredSW(url: string, found: unknown): void }) =>
    options.onRegisteredSW('sw.js', { update: look }),
}));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

it('looks for a new version when somebody comes back to the app, but not at every glance', () => {
  renderHook(useAppUpdates);
  const comeBack = () => document.dispatchEvent(new Event('visibilitychange'));
  comeBack();
  expect(look).not.toHaveBeenCalled(); // it has only just started
  vi.advanceTimersByTime(60_000);
  comeBack();
  comeBack();
  expect(look).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(60_000);
  comeBack();
  expect(look).toHaveBeenCalledTimes(2);
});
