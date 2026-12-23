/**
 * What features may use from the shell. Together with the types in `./extensions`, this is the only
 * part of `src/app` that a feature imports.
 */
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { create } from 'zustand';
import { repo, type UndoResult, usePlot } from '../db';
import { DEFAULT_TIME_ZONE, dateInZone } from '../domain/dates';
import type { ISODate } from '../domain/types';
import { showToast } from '../ui/Toast';
import type { Extensions, MapTarget } from './extensions';
import { extensions } from './registry';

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

export const sheetPath = ({ kind, id }: MapTarget, actionId?: string): string =>
  `/plot/${kind}/${encodeURIComponent(id)}${actionId ? `?do=${encodeURIComponent(actionId)}` : ''}`;

/** Kept with each sheet's entry in the browser history, to leave without piling up entries. */
interface SheetEntry {
  /** Presses of Back from here to the bare plot. 0 when it is not underneath. */
  toPlot: number;
  /** The same sheet without its action is one press of Back away. */
  overSheet?: boolean;
}

/**
 * Opens and closes the sheet. Its state is the address, so Back closes it, and so does its cross:
 * both end at the same entry of the history.
 */
export function useSheet() {
  const navigate = useNavigate();
  const { pathname, state, key } = useLocation();
  const here = state as SheetEntry | null;
  const isOpen = /^\/plot\/(bed|tree|structure|area)\//.test(pathname);
  // Going back takes a moment. A second tap in the meantime must not go back twice.
  const leaving = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new key means that the page has moved
  useEffect(() => {
    leaving.current = false;
  }, [key]);
  const goBack = (steps: number) => {
    if (leaving.current) return;
    leaving.current = true;
    navigate(-steps);
  };

  return {
    /** Shows something, in place of what the sheet shows now. `action` opens its choices. */
    open: (target: MapTarget, { action }: { action?: string } = {}) =>
      navigate(sheetPath(target, action), {
        replace: isOpen,
        state: { toPlot: isOpen ? (here?.toPlot ?? 0) : pathname === '/plot' ? 1 : 0 },
      }),
    close: () => {
      if (here?.toPlot) goBack(here.toPlot);
      else navigate('/plot', { replace: true });
    },
    /** Goes one level deeper, into an action's choices. Back returns to the sheet. */
    openAction: (target: MapTarget, action: string) =>
      navigate(sheetPath(target, action), {
        state: { toPlot: here?.toPlot ? here.toPlot + 1 : 0, overSheet: true },
      }),
    closeAction: (target: MapTarget) => {
      if (here?.overSheet) goBack(1);
      else navigate(sheetPath(target), { replace: true, state: here });
    },
  };
}

/** Pixels of the map that the sheet covers, so that the map can keep the selection in view. */
export const useSheetHeight = (): number => useShellStore((s) => s.sheetHeightPx);

/** Opens the quick actions for something on the map, at a point on the screen. */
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
