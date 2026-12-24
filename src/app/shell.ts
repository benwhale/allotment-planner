/**
 * What features may use from the shell. Together with the types in `./extensions`, this is the only
 * part of `src/app` that a feature imports.
 */
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { repo, type UndoResult, usePlot } from '../db';
import { DEFAULT_TIME_ZONE, dateInZone } from '../domain/dates';
import type { ISODate } from '../domain/types';
import { showToast } from '../ui/Toast';
import type { Extensions, MapTarget } from './extensions';
import { extensions } from './registry';
import { useSheetNavigation } from './sheet/navigation';

export { ErrorBoundary } from './ErrorBoundary';
export { Screen } from './Screen';

/** Everything features have plugged into one place, in order. */
export function useExtensions<K extends keyof Extensions>(key: K): Extensions[K] {
  return extensions()[key];
}

// ── Today's date ─────────────────────────────────────────────────────────────

/** The date at the plot. It moves on by itself at midnight and when the app is opened again. */
export function useToday(): ISODate {
  const zone = usePlot()?.location?.timezone ?? DEFAULT_TIME_ZONE;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return dateInZone(now, zone);
}

// ── Undo ─────────────────────────────────────────────────────────────────────

/** Says what an undo could not do, or nothing when it worked. */
export function reportUndo(result: UndoResult): void {
  if (!result.ok && result.reason === 'changed-since') {
    showToast({ title: 'That can’t be undone now', detail: 'Something else has changed since.' });
  }
}

/**
 * Says what was done and offers to undo it:
 *
 *   const { historyId } = await repo.transaction('Water', …);
 *   toastUndo('Watered 3 beds', historyId);
 */
export function toastUndo(title: string, historyId: number | null): void {
  showToast({
    title,
    action:
      historyId === null
        ? undefined
        : { label: 'Undo', run: () => void repo.undo({ historyId }).then(reportUndo) },
  });
}

// ── The sheet and its long-press menu ────────────────────────────────────────

interface ShellState {
  /** How much of the bottom of the screen the sheet covers, in pixels; 0 when closed or beside. */
  sheetHeightPx: number;
  setSheetHeight(px: number): void;
  menu: { target: MapTarget; at: { x: number; y: number } } | null;
  setMenu(menu: ShellState['menu']): void;
  tabBarHidden: boolean;
  setTabBarHidden(hidden: boolean): void;
}

export const useShellStore = create<ShellState>((set) => ({
  sheetHeightPx: 0,
  setSheetHeight: (sheetHeightPx) => set({ sheetHeightPx }),
  menu: null,
  setMenu: (menu) => set({ menu }),
  tabBarHidden: false,
  setTabBarHidden: (tabBarHidden) => set({ tabBarHidden }),
}));

/**
 * Opens and closes the sheet. Its state is the address, so Back closes it, and so does its cross:
 * both end at the same entry of the history.
 */
export function useSheet() {
  const { open, close } = useSheetNavigation();
  return {
    /** Shows something, in place of what the sheet shows now. `action` opens its choices. */
    open: (target: MapTarget, { action }: { action?: string } = {}) => open(target, action),
    close,
  };
}

/** Pixels of the map that the sheet covers, so that the map can keep the selection in view. */
export const useSheetHeight = (): number => useShellStore((s) => s.sheetHeightPx);

/**
 * Opens the quick actions for something on the map, at a point on the screen. A long press may call
 * this with the finger still down: lifting it leaves the menu open.
 */
export const openQuickActions = (target: MapTarget, at: { x: number; y: number }): void =>
  useShellStore.getState().setMenu({ target, at });

/** Takes the tab bar away while a mode such as "Edit layout" needs its place. */
export function useHideTabBar(hidden: boolean): void {
  const set = useShellStore((s) => s.setTabBarHidden);
  useEffect(() => {
    set(hidden);
    return () => set(false);
  }, [hidden, set]);
}
