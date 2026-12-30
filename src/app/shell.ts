/**
 * What features may use from the shell. Together with the types in `./extensions`, this is the only
 * part of `src/app` that a feature imports.
 */
import { useEffect, useMemo, useState } from 'react';
import { useMatch, useSearchParams } from 'react-router';
import { repo, type UndoResult, usePlot } from '../db';
import { DEFAULT_TIME_ZONE, dateInZone } from '../domain/dates';
import type { ISODate } from '../domain/types';
import { COMPUTER, useScreen } from '../ui/screen';
import { showToast, type ToastOptions } from '../ui/Toast';
import type { Extensions, MapTarget } from './extensions';
import { extensions } from './registry';
import { useSheetNavigation } from './sheet/navigation';
import { type Strip, useShellStore } from './store';

export { useIsFormBeside } from './BesidePlot';
export { ErrorBoundary } from './ErrorBoundary';
export { Mode, ModeButton, ModeSheet } from './Mode';
export { useBackFirst, useUndoKeys } from './mode-keys';
export { Screen, ScreenSheet, useBack } from './Screen';
export { StandingColumn, StandingPanel } from './StandingPanel';
export { confirmAll, type Unchecked, unchecked } from './sheet/check-all';
export { useReportedHeight, useSheetHeight } from './sheet/height';
export { useSaving } from './use-saving';

/** Whether there is room for more than a page and a sheet: `computer:` in the styles. */
export const useIsComputer = (): boolean => useScreen(COMPUTER);

/** Everything features have plugged into one place, in order. */
export function useExtensions<K extends keyof Extensions>(key: K): Extensions[K] {
  return extensions()[key];
}

// ── The time ─────────────────────────────────────────────────────────────────

/** The time, to the minute. It moves on by itself and when the app is opened again. */
export function useNow(): number {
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
  return now;
}

/** The date at the plot. It moves on by itself at midnight and when the app is opened again. */
export function useToday(): ISODate {
  const zone = usePlot()?.location?.timezone ?? DEFAULT_TIME_ZONE;
  const now = useNow();
  // It is asked for in most of what is drawn, and a calendar is slow to ask.
  return useMemo(() => dateInZone(now, zone), [now, zone]);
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
 *
 * When the app chose something for the user, `detail` says what, and `otherAction` offers to choose
 * again.
 */
export function toastUndo(
  title: string,
  historyId: number | null,
  { detail, otherAction }: Pick<ToastOptions, 'detail' | 'otherAction'> = {},
): void {
  showToast({
    title,
    detail,
    otherAction,
    action:
      historyId === null
        ? undefined
        : { label: 'Undo', run: () => void repo.undo({ historyId }).then(reportUndo) },
  });
}

/** Waits for something to be saved and offers to undo it, or says that it did not work. */
export async function saved(
  title: string,
  save: Promise<number | null>,
  options?: Parameters<typeof toastUndo>[2],
): Promise<boolean> {
  try {
    toastUndo(title, await save, options);
    return true;
  } catch {
    showToast({ title: 'That could not be saved', detail: 'Nothing was changed. Try again.' });
    return false;
  }
}

/**
 * How much the strip covers at the foot of a screen that has one, in pixels. A mode that hides it
 * leaves it its room, so that what is above it stays where it is.
 */
export const useStrip = (): Strip => useShellStore((s) => s.strip);

// ── The sheet and its long-press menu ────────────────────────────────────────

/**
 * Opens and closes the sheet. Its state is the address, so Back closes it, and so does its cross:
 * both end at the same entry of the history.
 */
export function useSheet() {
  const { open, close } = useSheetNavigation();
  return {
    /**
     * Shows something, in place of what the sheet shows now. `action` opens its choices, and `params`
     * go into the address for them.
     */
    open: (
      target: MapTarget,
      { action, params }: { action?: string; params?: Record<string, string> } = {},
    ) => open(target, action, params),
    close,
  };
}

/**
 * A sheet about the plot as a whole, such as View, by a name of its own. It has an address too,
 * `#/plot?sheet=<name>`: Back closes it, and the sheet of whatever is tapped next takes its place.
 */
export function usePlotSheet(name: string) {
  const { open, closeIfAt } = useSheetNavigation();
  const [params] = useSearchParams();
  const isOnPlot = useMatch('/plot') !== null;
  return {
    isOpen: isOnPlot && params.get('sheet') === name,
    open: () => open(name),
    close: () => closeIfAt(name),
  };
}

/**
 * A tool of the map that stays on under sheets. Its state is in the address as well,
 * `#/plot?tool=<id>`, so Back leaves it, and closes a sheet that is open over it first.
 */
export function useToolSwitch(id: string) {
  const { openTool, leaveTool } = useSheetNavigation();
  return { switchOn: () => openTool(id), leave: leaveTool };
}

/**
 * The action whose choices are open in the sheet. A `Peek` whose lines come and go can stay out of
 * its way, so that nothing moves under the thumb.
 */
export const useOpenAction = (): string | null => useSearchParams()[0].get('do');

/**
 * Opens the quick actions for something on the map, at a point on the screen. A long press may call
 * this with the finger still down: lifting it leaves the menu open.
 */
export const openQuickActions = (target: MapTarget, at: { x: number; y: number }): void =>
  useShellStore.getState().setMenu({ target, at });

/** Takes the tab bar away, for a screen that belongs to none of the tabs. */
export function useHideTabBar(hidden: boolean): void {
  const set = useShellStore((s) => s.setTabBarHidden);
  useEffect(() => {
    set(hidden);
    return () => set(false);
  }, [hidden, set]);
}
