/** Weather and frost dates for the plot, kept up to date while a component uses them. */
import { useEffect, useMemo, useState } from 'react';
import { useStore } from 'zustand';
import { usePlot } from '@/db';
import { DEFAULT_TIME_ZONE } from '@/domain/dates';
import { frostDates } from '@/domain/frost';
import { formatAgo } from '@/domain/reasons';
import type { FrostDates } from '@/domain/types';
import { type PlotTime, type Warmth, warmthOf } from '@/domain/weather';
import { once } from '../once';
import { weatherService } from './instance';
import type { WeatherState } from './service';
import { localTimeIn } from './zone';

/** The time now, in steps, so that a component re-renders only when a step has passed. */
function useNow(stepMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const update = () =>
      setNow((was) =>
        Math.floor(Date.now() / stepMs) === Math.floor(was / stepMs) ? was : Date.now(),
      );
    const timer = setInterval(update, Math.min(stepMs, 30_000));
    // Timers stop while a phone sleeps.
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [stepMs]);
  return now;
}

/** The date and the hour on the plot at a moment, for code that is not a component. */
export function plotTimeAt(epochMs: number, timezone = DEFAULT_TIME_ZONE): PlotTime {
  const { date, hour } = localTimeIn(timezone)(epochMs);
  return { date, hour };
}

/** Today's date and the hour on the plot. Changes on the hour. */
export function usePlotTime(): PlotTime {
  const timezone = usePlot()?.location?.timezone ?? DEFAULT_TIME_ZONE;
  const localTime = useMemo(() => localTimeIn(timezone), [timezone]);
  const { date, hour } = localTime(useNow(15 * 60_000));
  return useMemo(() => ({ date, hour }), [date, hour]);
}

export interface Weather extends WeatherState {
  /** 'just now', '5 hours ago'. Null when there is no weather yet. */
  age: string | null;
  /** For a button: asks now instead of waiting for the next due time. */
  refresh: () => void;
}

const refresh = () => void weatherService.refresh({ force: true });

export function useWeather(): Weather {
  const plot = usePlot();
  const isLoaded = plot !== undefined;
  const { lat, lon, timezone } = plot?.location ?? {};

  useEffect(() => weatherService.connect(), []);
  useEffect(() => {
    if (!isLoaded) return;
    const isSet = lat !== undefined && lon !== undefined && timezone !== undefined;
    void weatherService.setLocation(isSet ? { lat, lon, timezone } : null);
  }, [isLoaded, lat, lon, timezone]);

  const state = useStore(weatherService.store);
  const now = useNow(60_000);
  const age = state.updatedAt === null ? null : formatAgo(state.updatedAt, now);
  return useMemo(() => ({ ...state, age, refresh }), [state, age]);
}

/** Nobody waits longer than this for the weather. Without it nothing is held back for it. */
const WAIT_MS = 1000;

/**
 * Whether a page that is drawn by the weather should still wait for it. Dates move when it comes,
 * so a page that did not wait would change under the finger.
 */
export function useIsWeatherAwaited(orElse = false): boolean {
  const { status } = useWeather();
  const [isOver, setIsOver] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsOver(true), WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  return !isOver && (status === 'loading' || orElse);
}

/** What is usual never depends on the day, and it is slow to work out, so there is one for the app. */
const usualWarmth = once((climate: WeatherState['climate']) => warmthOf([], climate, '2000-01-01'));

/** How warm it usually is on the plot. Null until its history has loaded. */
export const useUsualWarmth = (): Warmth | null => usualWarmth(useWeather().climate);

/** Frost dates for a year, from local history, the microclimate and the user's own dates. */
export function useFrostDates(year: number): FrostDates {
  const { climate } = useWeather();
  const settings = usePlot()?.frost;
  return useMemo(() => frostDates(climate, settings, year), [climate, settings, year]);
}
