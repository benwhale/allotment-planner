import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import { aPlot } from '@/test/db';
import archive from './fixtures/archive.json';
import forecast from './fixtures/forecast.json';
import { useFrostDates, usePlotTime, useWeather } from './hooks';

const NOW = Date.UTC(2026, 11, 23, 12, 30);
const location = { lat: 1.234, lon: 2.345, timezone: 'Europe/London' };

const fetching = vi.fn(
  async (url: string) =>
    new Response(JSON.stringify(url.includes('archive-api') ? archive : forecast)),
);

beforeEach(async () => {
  // Only the clock is held still: the database needs real timers.
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  vi.stubGlobal('fetch', fetching);
  fetching.mockClear();
  await Promise.all(db.tables.map((t) => t.clear()));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useWeather', () => {
  it('follows the plot: no location, then its weather, then its age', async () => {
    const { result: plot } = await repo.add('plots', aPlot());
    const { result } = renderHook(() => useWeather());
    await waitFor(() => expect(result.current.status).toBe('no-location'));
    expect(fetching).not.toHaveBeenCalled();

    await act(() => repo.update('plots', plot.id, { location }));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.days).toHaveLength(19);
    expect(result.current.age).toBe('just now');
    await waitFor(async () => expect(await db.weatherDays.count()).toBe(19));
    const stored = await db.weatherDays.toArray();
    expect(stored.every((d) => d.key.startsWith('1.23,2.35:'))).toBe(true);

    await act(() => repo.update('plots', plot.id, { location: undefined }));
    await waitFor(() => expect(result.current.status).toBe('no-location'));
    expect(result.current.age).toBeNull();
  });
});

describe('the weather service of the app', () => {
  it('keeps the weather on the device, but not on an address shared with other sites', async () => {
    for (const [hostname, kept] of [
      ['someone.github.io', 19],
      ['raw.githack.com', 0],
    ] as const) {
      vi.stubGlobal('location', { hostname });
      vi.resetModules();
      const { weatherService } = await import('./instance');
      const saved = (await import('@/db')).db.weatherDays;
      await saved.clear();
      const close = weatherService.connect();
      weatherService.setLocation(location);
      await waitFor(() =>
        expect(weatherService.store.getState()).toMatchObject({
          status: 'ready',
          refreshing: false,
        }),
      );
      expect(await saved.count()).toBe(kept);
      close();
    }
  });
});

describe('useFrostDates', () => {
  it("uses UK dates until history loads, and the user's own dates always", async () => {
    const { result: plot } = await repo.add('plots', aPlot());
    const { result } = renderHook(() => useFrostDates(2027));
    expect(result.current.source).toBe('default');
    await act(() =>
      repo.update('plots', plot.id, {
        frost: { microclimate: 'average', override: { lastFrost: '05-10' } },
      }),
    );
    await waitFor(() =>
      expect(result.current).toMatchObject({ source: 'override', lastSafe: '2027-05-10' }),
    );
  });
});

describe('usePlotTime', () => {
  it("gives the date and hour in the plot's own zone", async () => {
    await repo.add('plots', aPlot({ location: { ...location, timezone: 'Pacific/Auckland' } }));
    const { result } = renderHook(() => usePlotTime());
    expect(result.current).toEqual({ date: '2026-12-23', hour: 12 });
    await waitFor(() => expect(result.current).toEqual({ date: '2026-12-24', hour: 1 }));
  });
});
