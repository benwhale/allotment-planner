import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { db, repo, useLayout, useRows } from '@/db';
import { useWeather } from '@/services/weather';
import { aPlot } from '@/test/db';
import { start } from './start';

const location = { lat: 1.234, lon: 2.345, timezone: 'Europe/London' };

/** A typeface as the browser lists it. English needs the one that starts at U+0. */
const aFace = (unicodeRange: string, load = async () => undefined as unknown) => ({
  unicodeRange,
  load: vi.fn(load),
});
const listed = (faces: ReturnType<typeof aFace>[]) =>
  Object.defineProperty(document, 'fonts', { value: faces, configurable: true });

beforeEach(async () => {
  vi.stubGlobal('fetch', vi.fn());
  await repo.add('plots', aPlot({ location }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'fonts');
});

it('has all that a screen needs for its first render, without asking the network', async () => {
  const date = '2026-12-23';
  const day = { date, kind: 'observed', rainMm: 1, et0Mm: 1, tMinC: 4, tMaxC: 9 } as const;
  await repo.putWeatherDays([{ ...day, key: `1.23,2.35:${date}`, fetchedAt: Date.now() }]);
  const english = aFace('U+0-FF, U+131');
  const greek = aFace('U+370-377');
  listed([english, greek]);

  await start();
  expect(english.load).toHaveBeenCalled();
  expect(greek.load).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();

  const seen: unknown[][] = [];
  renderHook(() => {
    seen.push([useLayout()?.plot.name, useRows('beds')?.length, useWeather().days.length]);
  });
  expect(seen[0]).toEqual(['Test plot', await db.beds.count(), 1]);
});

it('opens all the same when a typeface cannot be had, or does not come', async () => {
  const broken = aFace('U+0-FF', () => Promise.reject(new Error('No network')));
  const slow = aFace('U+0000-00FF', () => new Promise(() => {}));
  listed([broken, slow]);
  const { setTimeout: later } = globalThis;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms = 0, ...rest: []) =>
    later(run, ms === 2000 ? 50 : ms, ...rest)) as typeof setTimeout);
  await start();
  expect(slow.load).toHaveBeenCalled();
});
