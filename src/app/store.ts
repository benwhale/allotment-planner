/** What the parts of the shell tell each other. Features use what `./shell` makes of it. */
import { create } from 'zustand';
import type { MapTarget } from './extensions';

export interface Strip {
  /** 0 without a strip, or where it is in the title bar. A mode that hides it leaves it its room. */
  px: number;
  isHidden: boolean;
}

export const noStrip: Strip = { px: 0, isHidden: false };

interface ModeWords {
  title: string;
  detail: string | undefined;
  /** The same for a title bar with little room. */
  shortTitle: string | undefined;
  shortDetail: string | undefined;
}

interface ShellState {
  /** How much of the bottom of the screen each sheet covers, in pixels; 0 when closed or beside. */
  sheetHeights: Readonly<Record<string, number>>;
  setSheetHeight(sheet: string, px: number): void;
  menu: { target: MapTarget; at: { x: number; y: number } } | null;
  setMenu(menu: ShellState['menu']): void;
  tabBarHidden: boolean;
  setTabBarHidden(hidden: boolean): void;
  /** What the title bar says while a `<Mode>` is on the page. */
  mode: ModeWords | null;
  setMode(mode: ShellState['mode']): void;
  /** The place in the title bar for the mode's own controls. */
  modeAside: HTMLElement | null;
  setModeAside(element: HTMLElement | null): void;
  /** How high the mode's buttons stand at the bottom of a phone, in pixels. The sheet rests on them. */
  modeBarPx: number;
  setModeBar(px: number): void;
  /** What the strip of a screen covers above them, in pixels. */
  strip: Strip;
  setStrip(strip: Strip): void;
}

export const useShellStore = create<ShellState>((set) => ({
  sheetHeights: {},
  setSheetHeight: (sheet, px) =>
    set(({ sheetHeights }) => ({ sheetHeights: { ...sheetHeights, [sheet]: px } })),
  menu: null,
  setMenu: (menu) => set({ menu }),
  tabBarHidden: false,
  setTabBarHidden: (tabBarHidden) => set({ tabBarHidden }),
  mode: null,
  setMode: (mode) => set({ mode }),
  modeAside: null,
  setModeAside: (modeAside) => set({ modeAside }),
  modeBarPx: 0,
  setModeBar: (modeBarPx) => set({ modeBarPx }),
  strip: noStrip,
  setStrip: (strip) => set({ strip }),
}));
