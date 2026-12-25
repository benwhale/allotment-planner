/**
 * Keeps the weather for one place up to date: cache first, then the network when the cache is more
 * than three hours old. A failed request never costs the user the days they already have.
 */
import { createStore } from 'zustand/vanilla';
import { addDays, dateInZone, daysBetween, yearOf } from '@/domain/dates';
import { climateStats } from '@/domain/frost';
import type { ClimateStats, ISODate, PlotLocation, WeatherDay } from '@/domain/types';
import type { WeatherCache } from './cache';
import {
  placeOf,
  WeatherError,
  type WeatherErrorKind,
  type WeatherPlace,
  type WeatherProvider,
} from './provider';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** The source updates about hourly, but the plot does not change that fast. */
export const REFRESH_MS = 3 * HOUR;
/** The most the forecast service gives in one request. */
export const PAST_DAYS = 92;
export const FORECAST_DAYS = 16;
/** The last few days are still being revised as measurements come in. */
const REVISED_DAYS = 5;
const CLIMATE_YEARS = 30;
const LONGEST_WAIT_MS = HOUR;

export interface WeatherProblem {
  kind: WeatherErrorKind;
  /** When the app will try again by itself. */
  retryAt: number;
}

export interface WeatherState {
  /** 'unavailable' means that nothing is cached and the latest attempt failed. */
  status: 'loading' | 'no-location' | 'ready' | 'unavailable';
  place: WeatherPlace | null;
  /** Oldest first, as the source gave them. The user's rain gauge is not applied. */
  days: WeatherDay[];
  /** Null until 30 years of history have loaded once. */
  climate: ClimateStats | null;
  /** Epoch ms of the newest data. */
  updatedAt: number | null;
  refreshing: boolean;
  /** Set while the latest forecast request has failed. */
  problem: WeatherProblem | null;
}

const nothing: WeatherState = {
  status: 'loading',
  place: null,
  days: [],
  climate: null,
  updatedAt: null,
  refreshing: false,
  problem: null,
};

type Job = 'forecast' | 'gap' | 'climate';

/** Everything that belongs to one place, so that a move leaves nothing behind. */
interface Session {
  place: WeatherPlace;
  abort: AbortController;
  /** Reading the cache, while that is going on. */
  loading: Promise<void> | null;
  /** Requests under way, so that none is made twice at the same time. */
  requests: Partial<Record<Job, Promise<void>>>;
  /** The archive has been asked, so days it does not have are not asked for again. */
  isGapFilled: boolean;
  retries: Partial<Record<Job, { attempts: number; at: number; kind: WeatherErrorKind }>>;
}

export interface WeatherServiceOptions {
  provider: WeatherProvider;
  cache: WeatherCache;
  now?: () => number;
  /** 0 to 1. Spreads retries out, so that many devices do not all come back at once. */
  random?: () => number;
}

/** The last year whose history is complete. The archive runs about a week behind. */
function lastFullYear(today: ISODate): number {
  return today.slice(5) >= '01-10' ? yearOf(today) - 1 : yearOf(today) - 2;
}

function merge(old: readonly WeatherDay[], fresh: readonly WeatherDay[]): WeatherDay[] {
  const byDate = new Map(old.map((d) => [d.date, d]));
  for (const day of fresh) byDate.set(day.date, day);
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

const newest = (days: readonly WeatherDay[]) =>
  days.length ? Math.max(...days.map((d) => d.fetchedAt)) : null;

export function createWeatherService({
  provider,
  cache,
  // Looked up on each call, so that a clock replaced later, as in tests, is the one that counts.
  now = () => Date.now(),
  random = Math.random,
}: WeatherServiceOptions) {
  const store = createStore<WeatherState>(() => nothing);
  let session: Session | null = null;
  let listeners = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const todayAt = (place: WeatherPlace) => dateInZone(now(), place.timezone);
  const isCurrent = (s: Session) => session === s;
  /** Changes the state unless the user has moved on to another place. */
  const set = (s: Session, patch: Partial<WeatherState>) => {
    if (isCurrent(s)) store.setState(patch);
  };

  /** Takes in what is cached, including what another tab may have fetched since. */
  function loadCache(s: Session): Promise<void> {
    s.loading ??= readCache(s).finally(() => {
      s.loading = null;
    });
    return s.loading;
  }

  async function readCache(s: Session): Promise<void> {
    try {
      const cached = await cache.load(s.place.key);
      const { days, climate, updatedAt } = store.getState();
      if (!isCurrent(s)) return;
      const cachedAt = newest(cached.days);
      if (cachedAt === null || (updatedAt !== null && cachedAt <= updatedAt)) {
        if (!climate && cached.climate) set(s, { climate: cached.climate });
        return;
      }
      set(s, {
        status: 'ready',
        days: merge(days, cached.days),
        climate: cached.climate ?? climate,
        updatedAt: cachedAt,
        problem: null,
      });
      delete s.retries.forecast;
    } catch {
      // Without storage the app still works while it is online.
    }
  }

  const measured = () => store.getState().days.filter((d) => d.kind === 'observed');

  /** Storage can be full or blocked. The days in memory are still good. */
  const keep = (saving: Promise<void>) => saving.catch(() => undefined);

  /** How far back to ask: three months at first, then only to the oldest day that can change. */
  function pastDaysNeeded(today: ISODate): number {
    const settled = new Set(
      measured()
        .filter((d) => d.fetchedAt >= Date.parse(d.date) + REVISED_DAYS * DAY)
        .map((d) => d.date),
    );
    for (let n = PAST_DAYS; n > REVISED_DAYS; n--) {
      if (!settled.has(addDays(today, -n))) return n;
    }
    return REVISED_DAYS;
  }

  async function fetchForecast(s: Session): Promise<void> {
    const today = todayAt(s.place);
    const fetchedAt = now();
    const needed = pastDaysNeeded(today);
    // A night starts on the evening before, so the oldest day needs the day before it as well.
    const pastDays = Math.min(PAST_DAYS, needed + 1);
    const reply = await provider.forecast(
      s.place,
      { today, fetchedAt, pastDays, forecastDays: FORECAST_DAYS },
      s.abort.signal,
    );
    const days = reply.filter((d) => d.date >= addDays(today, -needed));
    if (days.length === 0) throw new WeatherError('failed', 'The forecast had no complete days');
    set(s, {
      status: 'ready',
      days: merge(store.getState().days, days),
      updatedAt: fetchedAt,
      problem: null,
    });
    await keep(cache.saveDays(days));
  }

  /**
   * Days older than the forecast service reaches, after the app was not opened for months. The last
   * days before that pause hold only what was forecast, so they count as missing too.
   */
  function gap(today: ISODate): { from: ISODate; to: ISODate } | null {
    const known = new Set(measured().map((d) => d.date));
    const first = store.getState().days[0]?.date;
    const reach = addDays(today, -PAST_DAYS - 1);
    if (!first || first > reach) return null;
    const missing: ISODate[] = [];
    for (let n = daysBetween(first, reach); n >= 0; n--) {
      const date = addDays(reach, -n);
      if (!known.has(date)) missing.push(date);
    }
    const [from, to] = [missing[0], missing.at(-1)];
    return from && to ? { from, to } : null;
  }

  async function fillGap(s: Session, { from, to }: { from: ISODate; to: ISODate }): Promise<void> {
    const history = await provider.history(s.place, from, to, s.abort.signal);
    const known = new Set(measured().map((d) => d.date));
    // Not counted as fresh: these days say nothing about how old the forecast is.
    const days = history.flatMap((d): WeatherDay[] =>
      known.has(d.date) || d.tMaxC === undefined || d.rainMm === undefined || d.et0Mm === undefined
        ? []
        : [
            {
              key: `${s.place.key}:${d.date}`,
              date: d.date,
              kind: 'observed',
              rainMm: d.rainMm,
              et0Mm: d.et0Mm,
              tMinC: d.tMinC,
              tMaxC: d.tMaxC,
              fetchedAt: 0,
            },
          ],
    );
    set(s, { days: merge(store.getState().days, days) });
    s.isGapFilled = true;
    await keep(cache.saveDays(days));
  }

  async function fetchClimate(s: Session, lastYear: number): Promise<void> {
    const history = await provider.history(
      s.place,
      `${lastYear - CLIMATE_YEARS + 1}-01-01`,
      `${lastYear}-12-31`,
      s.abort.signal,
    );
    const climate = climateStats(s.place.key, history, now());
    if (climate.years === 0) throw new WeatherError('failed', 'The history had no complete years');
    set(s, { climate });
    await keep(cache.saveClimate(climate));
  }

  const isForecastDue = () => {
    const { updatedAt } = store.getState();
    // A clock that was put back must not stop updates.
    return updatedAt === null || now() - updatedAt >= REFRESH_MS || updatedAt > now() + MINUTE;
  };
  const isClimateDue = (place: WeatherPlace) => {
    const { climate } = store.getState();
    const computedFor = climate && lastFullYear(dateInZone(climate.computedAt, place.timezone));
    // An older version of the app did not work out what a cool and a warm year are like.
    const isShort = climate?.normals !== undefined && climate.normals.coolC === undefined;
    return isShort || computedFor !== lastFullYear(todayAt(place));
  };

  /** Makes one request, unless it is under way already or failed too recently. */
  function attempt(s: Session, job: Job, force: boolean, work: () => Promise<void>): Promise<void> {
    const underWay = s.requests[job];
    if (underWay) return underWay;
    const last = s.retries[job];
    if (last && !force && now() < last.at) return Promise.resolve();
    set(s, { refreshing: true });
    const request = tryOnce(s, job, force, work).finally(() => {
      delete s.requests[job];
      set(s, { refreshing: Object.keys(s.requests).length > 0 });
    });
    s.requests[job] = request;
    return request;
  }

  /** Notes when to try again if the work fails. */
  async function tryOnce(
    s: Session,
    job: Job,
    force: boolean,
    work: () => Promise<void>,
  ): Promise<void> {
    try {
      await work();
      delete s.retries[job];
    } catch (error) {
      if (s.abort.signal.aborted) return;
      const before = s.retries[job]?.attempts ?? 0;
      // A press on the button comes on top, so it does not make the next wait longer.
      const attempts = force ? Math.max(1, before) : before + 1;
      const { kind, retryAfterMs = 0 } =
        error instanceof WeatherError ? error : new WeatherError('failed', String(error));
      const backoff = Math.min(LONGEST_WAIT_MS, MINUTE * 2 ** (attempts - 1));
      const wait = Math.max(backoff * (0.8 + 0.4 * random()), Math.min(retryAfterMs, DAY));
      s.retries[job] = { attempts, at: now() + wait, kind };
      if (job === 'forecast') {
        set(s, {
          problem: { kind, retryAt: now() + wait },
          status: store.getState().days.length ? 'ready' : 'unavailable',
        });
      }
    }
  }

  /**
   * Fetches what is due. `force` is for a button: it does not wait for the next due time. The parts
   * run on their own, so a press on the button counts even while the long history is loading.
   */
  async function refresh({ force = false }: { force?: boolean } = {}): Promise<void> {
    const s = session;
    if (!s) return;
    await s.loading;
    // Another tab may have fetched since, which saves a request.
    if (isForecastDue()) await loadCache(s);
    if (!isCurrent(s)) return;
    // After a failed press on the button, the retry is due even though the forecast may not be.
    if (force || isForecastDue() || s.retries.forecast) {
      await attempt(s, 'forecast', force, () => fetchForecast(s));
    }
    // If the forecast cannot be had, the rest cannot either.
    if (!s.retries.forecast) await fetchHistory(s, force);
    if (isCurrent(s)) schedule();
  }

  async function fetchHistory(s: Session, force: boolean): Promise<void> {
    if (!isCurrent(s)) return;
    const missing = s.isGapFilled ? null : gap(todayAt(s.place));
    if (missing) await attempt(s, 'gap', force, () => fillGap(s, missing));
    // What another tab has fetched since no longer needs a retry here.
    else delete s.retries.gap;
    if (!isCurrent(s)) return;
    const year = lastFullYear(todayAt(s.place));
    if (isClimateDue(s.place)) await attempt(s, 'climate', force, () => fetchClimate(s, year));
    else delete s.retries.climate;
  }

  /** Looks again when the next thing is due, while a screen is showing the weather. */
  function schedule(): void {
    clearTimeout(timer);
    if (!session || listeners === 0) return;
    const { forecast, ...others } = session.retries;
    const next = (store.getState().updatedAt ?? now()) + REFRESH_MS;
    const due = forecast?.at ?? Math.min(next, ...Object.values(others).map((r) => r.at));
    timer = setTimeout(check, Math.max(MINUTE / 2, due - now()));
  }

  const isHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

  function check(): void {
    // A hidden page waits until the user comes back to it.
    if (!isHidden()) void refresh();
  }

  /**
   * The connection came back, or the user did. A wait for the forecast is over then, because a phone
   * on a weak signal may never say that it was offline. A busy service still gets its rest. So does
   * the long history, because it costs the source a lot, unless the phone itself said that it was
   * offline when the request failed.
   */
  function comeBack(): void {
    if (isHidden()) return;
    for (const [job, retry] of Object.entries(session?.retries ?? {})) {
      const isOver = retry.kind === 'offline' || (job === 'forecast' && retry.kind === 'failed');
      if (isOver) Object.assign(retry, { attempts: 0, at: now() });
    }
    void refresh();
  }

  return {
    store,

    /**
     * Say where the plot is, or null when the user has not said. Safe to call repeatedly. Settles
     * when the weather kept for that place has been read.
     */
    async setLocation(
      location: Pick<PlotLocation, 'lat' | 'lon' | 'timezone'> | null,
    ): Promise<void> {
      const place = location && placeOf(location);
      if (
        session &&
        place?.key === session.place.key &&
        place.timezone === session.place.timezone
      ) {
        await session.loading;
        return;
      }
      if (!session && !place && store.getState().status === 'no-location') return;
      session?.abort.abort();
      clearTimeout(timer);
      session = null;
      if (!place) {
        store.setState({ ...nothing, status: 'no-location' });
        return;
      }
      store.setState({ ...nothing, place });
      const next: Session = {
        place,
        abort: new AbortController(),
        loading: null,
        requests: {},
        isGapFilled: false,
        retries: {},
      };
      session = next;
      const kept = loadCache(next);
      if (listeners > 0) void refresh();
      await kept;
    },

    refresh,

    /** Keeps the weather fresh while something shows it. Returns a function that stops. */
    connect(): () => void {
      listeners++;
      if (listeners === 1 && typeof window !== 'undefined') {
        window.addEventListener('online', comeBack);
        document.addEventListener('visibilitychange', comeBack);
      }
      check();
      let isConnected = true;
      return () => {
        if (!isConnected) return;
        isConnected = false;
        listeners--;
        if (listeners > 0) return;
        clearTimeout(timer);
        if (typeof window !== 'undefined') {
          window.removeEventListener('online', comeBack);
          document.removeEventListener('visibilitychange', comeBack);
        }
      };
    },
  };
}

export type WeatherService = ReturnType<typeof createWeatherService>;
