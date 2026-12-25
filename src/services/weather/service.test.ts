import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays } from '@/domain/dates';
import type { DailyClimate } from '@/domain/frost';
import type { ClimateStats, WeatherDay } from '@/domain/types';
import { testDb } from '@/test/db';
import { cacheFor, databaseCache, noCache, type WeatherCache } from './cache';
import { WeatherError, type WeatherProvider } from './provider';
import { createWeatherService, REFRESH_MS } from './service';

const HOUR = 3_600_000;
const MINUTE = 60_000;
const START = Date.UTC(2027, 3, 10, 12);
const TODAY = '2027-04-10';
const home = { lat: 1.234, lon: 2.345, timezone: 'Europe/London' };
const KEY = '1.23,2.35';

const aDay = (date: string, over: Partial<WeatherDay> = {}): WeatherDay => ({
  key: `${KEY}:${date}`,
  date,
  kind: date < TODAY ? 'observed' : 'forecast',
  rainMm: 1,
  et0Mm: 2,
  tMinC: 4,
  tMaxC: 12,
  fetchedAt: START,
  ...over,
});
const stretch = (from: string, count: number, over: Partial<WeatherDay> = {}) =>
  Array.from({ length: count }, (_, n) => aDay(addDays(from, n), over));
const aClimate = (over: Partial<ClimateStats> = {}): ClimateStats => ({
  key: KEY,
  computedAt: START,
  years: 30,
  lastFrostDoy: [100],
  firstFrostDoy: [310],
  lastGrassFrostDoy: [120],
  ...over,
});

/** A source that answers like Open-Meteo, and notes what it was asked. */
function aProvider() {
  const forecast = vi.fn<WeatherProvider['forecast']>(async (place, request) =>
    Array.from({ length: request.pastDays + request.forecastDays }, (_, n) => {
      const date = addDays(request.today, n - request.pastDays);
      return aDay(date, {
        key: `${place.key}:${date}`,
        kind: date < request.today ? 'observed' : 'forecast',
        fetchedAt: request.fetchedAt,
      });
    }),
  );
  const history = vi.fn<WeatherProvider['history']>(async (_place, from, to) => {
    const days: DailyClimate[] = [];
    for (let date = from; date <= to; date = addDays(date, 1)) {
      const isCold = date.slice(5) <= '04-20' || date.slice(5) >= '11-01';
      days.push({ date, tMinC: isCold ? -1 : 6, tMaxC: 14, rainMm: 2, et0Mm: 1 });
    }
    return days;
  });
  return { attribution: { text: 'Test', href: 'https://example.org/' }, forecast, history };
}

/** A cache in memory, so that fake timers do not hold up the database. */
function memoryCache(
  days: WeatherDay[] = [],
  climate: ClimateStats | null = null,
): WeatherCache & { days: Map<string, WeatherDay>; climate: ClimateStats | null } {
  const cache = {
    days: new Map(days.map((d) => [d.key, d])),
    climate,
    load: async (key: string) => ({
      days: [...cache.days.values()].filter((d) => d.key.startsWith(`${key}:`)),
      climate: cache.climate?.key === key ? cache.climate : null,
    }),
    saveDays: async (fresh: WeatherDay[]) => {
      for (const day of fresh) cache.days.set(day.key, day);
    },
    saveClimate: async (stats: ClimateStats) => {
      cache.climate = stats;
    },
  };
  return cache;
}

function setUp(cache: WeatherCache = memoryCache()) {
  const provider = aProvider();
  const service = createWeatherService({ provider, cache, random: () => 0.5 });
  const state = () => service.store.getState();
  /** Shows the weather on a screen and lets everything that is due finish. */
  const open = async (location: typeof home | null = home) => {
    const close = service.connect();
    service.setLocation(location);
    await vi.advanceTimersByTimeAsync(1);
    return close;
  };
  return { provider, service, state, open, cache };
}

const freshCache = (ageMs = 0) =>
  memoryCache(
    stretch(addDays(TODAY, -92), 92 + 16, { fetchedAt: START - ageMs }),
    aClimate({ computedAt: START - ageMs }),
  );

beforeEach(() => {
  vi.useFakeTimers({ now: START });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the weather kept from last time', () => {
  it('has been read when setting the location is done, without asking for new weather', async () => {
    const { provider, service, state } = setUp(freshCache(5 * 3_600_000));
    await service.setLocation(home);
    expect(state()).toMatchObject({ status: 'ready', climate: { key: KEY } });
    expect(state().days).toHaveLength(108);
    expect(provider.forecast).not.toHaveBeenCalled();
  });

  it('is waited for by everyone who sets the same location meanwhile', async () => {
    const { service, state } = setUp(freshCache());
    void service.setLocation(home);
    expect(state().status).toBe('loading');
    await service.setLocation(home);
    expect(state().status).toBe('ready');
  });
});

describe('the first time a location is set', () => {
  it('stores 92 past and 16 forecast days and 30 years of frost history', async () => {
    const cache = memoryCache();
    const { provider, state, open } = setUp(cache);
    expect(state().status).toBe('loading');
    await open();
    expect(provider.forecast.mock.calls[0]?.[1]).toEqual({
      today: TODAY,
      fetchedAt: START,
      pastDays: 92,
      forecastDays: 16,
    });
    expect(provider.history.mock.calls.map(([, from, to]) => [from, to])).toEqual([
      ['1997-01-01', '2026-12-31'],
    ]);
    expect(state()).toMatchObject({
      status: 'ready',
      updatedAt: START,
      problem: null,
      refreshing: false,
      climate: { key: KEY, years: 30 },
    });
    expect(state().days).toHaveLength(108);
    expect(state().days[0]?.date).toBe(addDays(TODAY, -92));
    expect(cache.days.size).toBe(108);
    expect(cache.climate?.lastFrostDoy[0]).toBe(110);
  });

  it('sends only rounded coordinates', async () => {
    const { provider, open } = setUp();
    await open();
    for (const [place] of [...provider.forecast.mock.calls, ...provider.history.mock.calls]) {
      expect(place).toEqual({ key: KEY, lat: 1.23, lon: 2.35, timezone: 'Europe/London' });
    }
  });

  it('asks nothing while there is no location', async () => {
    const { provider, state, open } = setUp();
    await open(null);
    expect(state().status).toBe('no-location');
    expect(provider.forecast).not.toHaveBeenCalled();
  });
});

describe('with a cache', () => {
  it('shows cached days and asks nothing while they are fresh', async () => {
    const { provider, state, open } = setUp(freshCache(2 * HOUR));
    await open();
    expect(state()).toMatchObject({ status: 'ready', updatedAt: START - 2 * HOUR });
    expect(provider.forecast).not.toHaveBeenCalled();
    expect(provider.history).not.toHaveBeenCalled();
  });

  it('refreshes after three hours, with only the days that can still change', async () => {
    const { provider, state, open } = setUp(freshCache(2 * HOUR));
    await open();
    await vi.advanceTimersByTimeAsync(HOUR + MINUTE);
    expect(provider.forecast).toHaveBeenCalledTimes(1);
    // Five days are still being revised, and the oldest of them needs the evening before it.
    expect(provider.forecast.mock.calls[0]?.[1].pastDays).toBe(6);
    expect(state().updatedAt).toBeGreaterThan(START);
    await vi.advanceTimersByTimeAsync(REFRESH_MS + MINUTE);
    expect(provider.forecast).toHaveBeenCalledTimes(2);
  });

  it('asks as far back as days are missing or were still being revised', async () => {
    const old = memoryCache(
      stretch(addDays(TODAY, -100), 80, { kind: 'observed', fetchedAt: START - 20 * 24 * HOUR }),
      aClimate(),
    );
    const { provider, state, open } = setUp(old);
    await open();
    // The last visit was 20 days ago. The four days before it had not settled by then.
    expect(provider.forecast.mock.calls[0]?.[1].pastDays).toBe(24 + 1);
    expect(state().days).toHaveLength(80 + 20 + 16);
  });

  it('keeps the night of every past day over daily visits', async () => {
    const { provider, state, open } = setUp();
    // As in a real reply, the first day has no night because its evening is not there.
    provider.forecast.mockImplementation(async (_place, request) =>
      Array.from({ length: request.pastDays + request.forecastDays }, (_, n) => {
        const date = addDays(request.today, n - request.pastDays);
        return aDay(date, {
          kind: date < request.today ? 'observed' : 'forecast',
          fetchedAt: request.fetchedAt,
          ...(n === 0 ? {} : { night: { minC: 3 } }),
        });
      }),
    );
    await open();
    await vi.advanceTimersByTimeAsync(20 * 24 * HOUR);
    const [oldest, ...others] = state().days;
    expect(oldest).not.toHaveProperty('night');
    expect(others.filter((d) => !d.night)).toEqual([]);
    expect(others.length).toBeGreaterThan(120);
  });

  it('fills a gap of more than 92 days from the archive, once', async () => {
    const old = memoryCache(
      stretch(addDays(TODAY, -200), 50, { kind: 'observed', fetchedAt: START - 150 * 24 * HOUR }),
      aClimate(),
    );
    const { provider, service, state, open } = setUp(old);
    await open();
    expect(provider.history.mock.calls.map(([, from, to]) => [from, to])).toEqual([
      [addDays(TODAY, -150), addDays(TODAY, -93)],
    ]);
    const dates = state().days.map((d) => d.date);
    expect(dates).toEqual(Array.from({ length: 200 + 16 }, (_, n) => addDays(TODAY, n - 200)));
    // Days from the archive say nothing about how old the forecast is.
    expect(state().updatedAt).toBe(START);
    await service.refresh({ force: true });
    expect(provider.history).toHaveBeenCalledTimes(1);
  });

  it('replaces an old forecast with what the archive measured', async () => {
    const lastVisit = START - 120 * 24 * HOUR;
    const old = memoryCache(
      [
        ...stretch(addDays(TODAY, -140), 20, { kind: 'observed', fetchedAt: lastVisit }),
        ...stretch(addDays(TODAY, -120), 16, { kind: 'forecast', fetchedAt: lastVisit }),
      ],
      aClimate(),
    );
    const { provider, state, open } = setUp(old);
    await open();
    expect(provider.history.mock.calls.map(([, from, to]) => [from, to])).toEqual([
      [addDays(TODAY, -120), addDays(TODAY, -93)],
    ]);
    const past = state().days.filter((d) => d.date < TODAY);
    expect(past).toHaveLength(140);
    expect(past.filter((d) => d.kind !== 'observed')).toEqual([]);
    expect(past.find((d) => d.date === addDays(TODAY, -110))?.rainMm).toBe(2);
    expect(past.find((d) => d.date === addDays(TODAY, -130))?.rainMm).toBe(1);
  });

  it('works out the frost history again each year, once the archive has the whole year', async () => {
    const computedIn2026 = aClimate({ computedAt: Date.UTC(2026, 11, 1) });
    vi.setSystemTime(Date.UTC(2027, 0, 5));
    const early = setUp(memoryCache([], computedIn2026));
    await early.open();
    expect(early.provider.history).not.toHaveBeenCalled();
    vi.setSystemTime(Date.UTC(2027, 0, 11));
    const later = setUp(memoryCache([], computedIn2026));
    await later.open();
    expect(later.provider.history.mock.calls[0]?.slice(1, 3)).toEqual(['1997-01-01', '2026-12-31']);
  });

  it('asks for the history once more when an older app version kept less of it', async () => {
    const monthly = Array(12).fill(1);
    const normals = { tMinC: monthly, tMaxC: monthly, rainMm: monthly, et0Mm: monthly };
    const cache = memoryCache(stretch(addDays(TODAY, -92), 108), aClimate({ normals }));
    const { provider, service, state, open } = setUp(cache);
    await open();
    expect(provider.history).toHaveBeenCalledTimes(1);
    expect(state().climate?.normals?.coolC).toHaveLength(12);
    await service.refresh({ force: true });
    expect(provider.history).toHaveBeenCalledTimes(1);
  });

  it('takes what another tab fetched instead of asking again', async () => {
    const cache = freshCache(2 * HOUR);
    const { provider, state, open } = setUp(cache);
    await open();
    await cache.saveDays(stretch(TODAY, 16, { fetchedAt: START + 30 * MINUTE, rainMm: 7 }));
    await vi.advanceTimersByTimeAsync(HOUR + MINUTE);
    expect(provider.forecast).not.toHaveBeenCalled();
    expect(state().updatedAt).toBe(START + 30 * MINUTE);
    expect(state().days.at(-1)?.rainMm).toBe(7);
  });
});

describe('when requests fail', () => {
  const offline = new WeatherError('offline', 'No connection');

  it('keeps every cached day and says what is wrong', async () => {
    const { provider, state, open } = setUp(freshCache(5 * HOUR));
    provider.forecast.mockRejectedValue(offline);
    await open();
    expect(state()).toMatchObject({
      status: 'ready',
      updatedAt: START - 5 * HOUR,
      refreshing: false,
      problem: { kind: 'offline', retryAt: START + MINUTE },
    });
    expect(state().days).toHaveLength(108);
  });

  it('is unavailable with nothing cached, and recovers', async () => {
    const { provider, state, open } = setUp();
    provider.forecast.mockRejectedValueOnce(offline);
    await open();
    expect(state().status).toBe('unavailable');
    expect(provider.history).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(state()).toMatchObject({ status: 'ready', problem: null });
  });

  it('waits longer after each failure, up to an hour', async () => {
    const { provider, state, open } = setUp(freshCache(5 * HOUR));
    provider.forecast.mockRejectedValue(new WeatherError('failed', 'HTTP 500'));
    await open();
    const waits: number[] = [];
    for (let n = 0; n < 8; n++) {
      const wait = (state().problem?.retryAt ?? 0) - Date.now();
      waits.push(Math.round(wait / MINUTE));
      await vi.advanceTimersByTimeAsync(wait);
    }
    expect(waits).toEqual([1, 2, 4, 8, 16, 32, 60, 60]);
    expect(provider.forecast).toHaveBeenCalledTimes(9);
  });

  it('waits as long as a busy service asks, even when the connection comes back', async () => {
    const { provider, state, open } = setUp(freshCache(5 * HOUR));
    provider.forecast.mockRejectedValue(new WeatherError('busy', 'HTTP 429', 2 * HOUR));
    await open();
    expect(state().problem).toEqual({ kind: 'busy', retryAt: START + 2 * HOUR });
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(HOUR);
    expect(provider.forecast).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(HOUR);
    expect(provider.forecast).toHaveBeenCalledTimes(2);
  });

  it('tries at once when the connection comes back', async () => {
    const { provider, state, open } = setUp(freshCache(5 * HOUR));
    provider.forecast.mockRejectedValueOnce(offline);
    await open();
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(1);
    expect(state()).toMatchObject({ problem: null, updatedAt: START + 1 });
  });

  it('tries at once when the user comes back, unless the service is busy', async () => {
    for (const kind of ['failed', 'busy'] as const) {
      vi.setSystemTime(START);
      const { provider, open } = setUp(freshCache(5 * HOUR));
      provider.forecast.mockRejectedValue(new WeatherError(kind, 'HTTP error', 3 * HOUR));
      const close = await open();
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(1);
      expect(provider.forecast).toHaveBeenCalledTimes(kind === 'busy' ? 1 : 2);
      close();
    }
  });

  it('starts with short waits again when the user comes back', async () => {
    const { provider, state, open } = setUp(freshCache(5 * HOUR));
    provider.forecast.mockRejectedValue(offline);
    await open();
    await vi.advanceTimersByTimeAsync(65 * MINUTE);
    const wait = () => (state().problem?.retryAt ?? 0) - Date.now();
    expect(wait()).toBeGreaterThan(20 * MINUTE);
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(Math.round(wait() / MINUTE)).toBe(1);
  });

  it('does not ask for the long history on every return after a server error', async () => {
    const longPause = () =>
      memoryCache(stretch('2026-12-01', 5, { fetchedAt: Date.UTC(2027, 0, 1) }), aClimate());
    for (const [kind, times] of [
      ['failed', 1],
      ['busy', 1],
      ['offline', 2],
    ] as const) {
      // The first cache lacks 30 years of climate, and the second a month of weather.
      for (const cache of [memoryCache(), longPause()]) {
        vi.setSystemTime(START);
        const { provider, open } = setUp(cache);
        provider.history.mockRejectedValue(new WeatherError(kind, 'No history'));
        const close = await open();
        document.dispatchEvent(new Event('visibilitychange'));
        await vi.advanceTimersByTimeAsync(1);
        expect(provider.history).toHaveBeenCalledTimes(times);
        close();
      }
    }
  });

  it('tries at once when the user asks', async () => {
    const { provider, service, state, open } = setUp(freshCache(5 * HOUR));
    provider.forecast.mockRejectedValueOnce(new WeatherError('busy', 'HTTP 429', 2 * HOUR));
    await open();
    await service.refresh({ force: true });
    expect(state().problem).toBeNull();
  });

  it('does not wait longer because the user pressed the button', async () => {
    const { provider, service, state, open } = setUp(freshCache(5 * HOUR));
    provider.forecast.mockRejectedValue(offline);
    await open();
    for (let n = 0; n < 8; n++) await service.refresh({ force: true });
    expect(provider.forecast).toHaveBeenCalledTimes(9);
    expect((state().problem?.retryAt ?? 0) - Date.now()).toBe(MINUTE);
  });

  it('makes good a failed press on the button, even if the weather was not old yet', async () => {
    const { provider, service, state, open } = setUp(freshCache(HOUR));
    await open();
    provider.forecast.mockRejectedValue(offline);
    await service.refresh({ force: true });
    expect(state().problem?.kind).toBe('offline');
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(provider.forecast).toHaveBeenCalledTimes(2);
    provider.forecast.mockResolvedValueOnce(stretch(TODAY, 16));
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(1);
    expect(provider.forecast).toHaveBeenCalledTimes(3);
    expect(state().problem).toBeNull();
  });

  it('hears the button while the history is still loading, and asks nothing twice', async () => {
    const { provider, service, state, open } = setUp();
    let release: () => void = () => undefined;
    const slow = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { history } = aProvider();
    provider.history.mockImplementationOnce(async (...asked) => {
      await slow;
      return history(...asked);
    });
    await open();
    expect(provider.forecast).toHaveBeenCalledTimes(1);
    expect(state()).toMatchObject({ status: 'ready', refreshing: true, climate: null });
    void service.refresh({ force: true });
    void service.refresh({ force: true });
    await vi.advanceTimersByTimeAsync(1);
    expect(provider.forecast).toHaveBeenCalledTimes(2);
    expect(provider.history).toHaveBeenCalledTimes(1);
    expect(state().refreshing).toBe(true);
    release();
    await vi.advanceTimersByTimeAsync(1);
    expect(state()).toMatchObject({ refreshing: false, climate: { years: 30 } });
  });

  it('does not let failing history hold up the forecast', async () => {
    const { provider, state, open } = setUp();
    provider.history.mockRejectedValueOnce(new WeatherError('busy', 'HTTP 429'));
    await open();
    expect(state()).toMatchObject({ status: 'ready', problem: null, climate: null });
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(state().climate?.years).toBe(30);
    expect(provider.forecast).toHaveBeenCalledTimes(1);
  });

  it('stops retrying the history once another tab has it', async () => {
    const cache = memoryCache();
    const { provider, state, open } = setUp(cache);
    provider.history.mockRejectedValue(new WeatherError('failed', 'HTTP 500'));
    await open();
    await cache.saveClimate(aClimate());
    await vi.advanceTimersByTimeAsync(REFRESH_MS + MINUTE);
    expect(state().climate?.years).toBe(30);
    const asked = provider.history.mock.calls.length;
    const waking = vi.spyOn(globalThis, 'setTimeout');
    await vi.advanceTimersByTimeAsync(2 * HOUR);
    expect(provider.history).toHaveBeenCalledTimes(asked);
    expect(waking).not.toHaveBeenCalled();
    waking.mockRestore();
  });

  it('treats a reply without a single whole day as a failure', async () => {
    const { provider, state, open } = setUp(freshCache(5 * HOUR));
    provider.forecast.mockResolvedValueOnce([]);
    await open();
    expect(state()).toMatchObject({ status: 'ready', problem: { kind: 'failed' } });
    expect(state().days).toHaveLength(108);
  });

  it('works without storage', async () => {
    const broken: WeatherCache = {
      load: () => Promise.reject(new Error('Blocked')),
      saveDays: () => Promise.reject(new Error('Full')),
      saveClimate: () => Promise.reject(new Error('Full')),
    };
    const { state, open } = setUp(broken);
    await open();
    expect(state()).toMatchObject({ status: 'ready', problem: null, climate: { years: 30 } });
  });
});

describe('moving the plot', () => {
  it('drops the old place at once, even with a request under way', async () => {
    const { provider, service, state, open } = setUp();
    let release: (days: WeatherDay[]) => void = () => undefined;
    let signal: AbortSignal | undefined;
    provider.forecast.mockImplementationOnce((_place, _request, given) => {
      signal = given;
      return new Promise((resolve) => {
        release = resolve;
      });
    });
    await open();
    service.setLocation({ ...home, lat: 9.876 });
    expect(signal?.aborted).toBe(true);
    release(stretch(TODAY, 3, { rainMm: 99 }));
    await vi.advanceTimersByTimeAsync(1);
    expect(state().place?.key).toBe('9.88,2.35');
    expect(state().days).toHaveLength(108);
    expect(state().days.every((d) => d.key.startsWith('9.88,2.35:') && d.rainMm === 1)).toBe(true);
  });

  it('does nothing for a move within the same kilometre', async () => {
    const { provider, service, state, open } = setUp();
    await open();
    const before = state();
    service.setLocation({ ...home, lat: 1.2301 });
    await vi.advanceTimersByTimeAsync(1);
    expect(state()).toBe(before);
    expect(provider.forecast).toHaveBeenCalledTimes(1);
  });

  it('forgets the weather when the location is removed', async () => {
    const { service, state, open } = setUp();
    await open();
    service.setLocation(null);
    expect(state()).toMatchObject({ status: 'no-location', days: [], climate: null, place: null });
  });
});

describe('while nothing shows the weather', () => {
  it('asks nothing after the last screen has gone', async () => {
    const { provider, open } = setUp(freshCache());
    const close = await open();
    close();
    close();
    await vi.advanceTimersByTimeAsync(10 * HOUR);
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(1);
    expect(provider.forecast).not.toHaveBeenCalled();
  });

  it('waits for a hidden page to be looked at again', async () => {
    const { provider, open } = setUp(freshCache());
    await open();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await vi.advanceTimersByTimeAsync(5 * HOUR);
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(1);
    expect(provider.forecast).not.toHaveBeenCalled();
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(1);
    expect(provider.forecast).toHaveBeenCalledTimes(1);
    visibility.mockRestore();
  });
});

describe('the database cache', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it('returns the days of one place in order, with its climate', async () => {
    const { db, repo } = testDb();
    const cache = databaseCache(db, repo);
    await cache.saveDays([
      ...stretch('2027-04-01', 3).reverse(),
      aDay('2027-04-01', { key: '1.23,2.350:x' }),
    ]);
    await cache.saveDays([aDay('2027-04-02', { key: '1.24,2.35:2027-04-02' })]);
    await cache.saveClimate(aClimate());
    const { days, climate } = await cache.load(KEY);
    expect(days.map((d) => d.date)).toEqual(['2027-04-01', '2027-04-02', '2027-04-03']);
    expect(climate?.key).toBe(KEY);
    expect(await cache.load('9.99,9.99')).toEqual({ days: [], climate: null });
  });

  it('is used everywhere but on an address shared with other sites', () => {
    const { db, repo } = testDb();
    expect(cacheFor('raw.githack.com', db, repo)).toBe(noCache);
    for (const hostname of ['someone.github.io', 'localhost', 'plot.example.ts.net', '']) {
      expect(cacheFor(hostname, db, repo)).not.toBe(noCache);
    }
  });

  it('keeps nothing on an address shared with other sites', async () => {
    await noCache.saveDays([aDay(TODAY)]);
    await noCache.saveClimate(aClimate());
    expect(await noCache.load(KEY)).toEqual({ days: [], climate: null });
  });
});
