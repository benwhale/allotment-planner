import { useCallback, useLayoutEffect } from 'react';
import { useShellStore } from '../store';

/** Pixels at the bottom of the screen that a sheet covers, whichever it is. */
export const useSheetHeight = (): number =>
  useShellStore((s) => Math.max(0, ...Object.values(s.sheetHeights)));

/**
 * What the sheets rest on in a mode, in pixels: its buttons, with the strip above them if it keeps
 * that. Otherwise they stand on the edge of the screen, and cover the tabs and the strip.
 */
export const useSheetFloor = (): number =>
  useShellStore(({ modeBarPx, strip }) =>
    modeBarPx > 0 ? modeBarPx + (strip.isHidden ? 0 : strip.px) : 0,
  );

/** What a sheet calls with its height, so that the map's controls and the notices rise with it. */
export function useReportedHeight(sheet: string): (px: number) => void {
  const set = useShellStore((s) => s.setSheetHeight);
  return useCallback((px) => set(sheet, px), [set, sheet]);
}

/** Notices, and the end of a long page, stay above a sheet, except a full one: it leaves no room. */
export function SheetLift() {
  const px = useSheetHeight();
  useLayoutEffect(() => {
    const lift = px < window.innerHeight * 0.7 ? px : 0;
    document.documentElement.style.setProperty('--sheet-lift', `${lift}px`);
  }, [px]);
  return null;
}
