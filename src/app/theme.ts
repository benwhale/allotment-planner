import { useEffect, useSyncExternalStore } from 'react';
import { useSetting } from '../db';
import type { Settings } from '../domain/types';
import { localKey } from '../env';

export type ThemeName = 'light' | 'dark' | 'sun';

/** index.html reads this before the first paint, because the database answers too late. */
const THEME_KEY = localKey('theme');

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

function useSystemDark(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = darkQuery();
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    () => darkQuery().matches,
  );
}

export function resolveTheme(setting: Settings['theme'], systemDark: boolean): ThemeName {
  if (setting !== 'system') return setting;
  return systemDark ? 'dark' : 'light';
}

/** Keeps the page in the chosen theme, and in Calm when that is on. */
export function useAppearance(): void {
  const setting = useSetting('theme');
  const calm = useSetting('calm');
  const systemDark = useSystemDark();

  useEffect(() => {
    if (!setting) return;
    const root = document.documentElement;
    root.dataset.theme = resolveTheme(setting, systemDark);
    const colour = getComputedStyle(root).getPropertyValue('--parchment').trim();
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', colour);
    try {
      localStorage.setItem(THEME_KEY, setting);
    } catch {
      // Storage can be blocked; the theme is then right a moment later.
    }
  }, [setting, systemDark]);

  useEffect(() => {
    document.documentElement.toggleAttribute('data-calm', Boolean(calm));
  }, [calm]);
}

/** Holds the screen on while the setting asks for it and the app is in view. */
export function useKeepAwake(): void {
  const on = useSetting('keepAwake');
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const hold = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (stopped) await next.release();
        else lock = next;
      } catch {
        // Refused, for example in low power mode. The screen just dims as usual.
      }
    };
    void hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', hold);
      void lock?.release();
    };
  }, [on]);
}
