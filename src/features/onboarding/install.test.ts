import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import { install, useIsInstalled, useWay } from './install';

beforeEach(async () => {
  await db.open();
});
afterEach(async () => {
  await db.delete();
});

it('is a button once the browser offers it, and no longer after that was used', async () => {
  const { result } = renderHook(useWay);
  expect(result.current).toBe('menu');
  const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn().mockResolvedValue({ outcome: 'dismissed' }),
  });
  act(() => void window.dispatchEvent(offer));
  expect(offer.defaultPrevented).toBe(true);
  expect(result.current).toBe('prompt');
  await act(install);
  expect(offer.prompt).toHaveBeenCalledTimes(1);
  expect(result.current).toBe('menu');
});

it('is remembered in this browser, which cannot tell the next time', async () => {
  const { result } = renderHook(useIsInstalled);
  expect(result.current).toBe(false);
  act(() => void window.dispatchEvent(new Event('appinstalled')));
  expect(result.current).toBe(true);
  await waitFor(async () =>
    expect(await repo.getSetting('onboardingChecklist')).toEqual({ install: true }),
  );
});
