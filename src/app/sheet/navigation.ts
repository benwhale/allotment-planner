/**
 * Where the sheet is in the browser history. Its state is the address: `/plot/bed/<id>`, with
 * `?do=<action id>` while an action's choices are open, or `/plot?sheet=<name>` for a sheet about the
 * plot as a whole, such as View.
 *
 * What is on the screen can be a step behind the address: a slow phone has yet to draw the last
 * tap when the next one comes, and a slow save ends after the user has moved on. So every move
 * looks at the address when it is made, and a tap says which entry of the history it was made in.
 */
import { matchPath, type NavigateFunction, parsePath, useNavigate } from 'react-router';
import type { MapTarget } from '../extensions';
import { parseTarget } from './records';

/** What a sheet is about: one thing on the plot, or the plot as a whole, by the name of the sheet. */
type About = MapTarget | string;

export function sheetPath(about: About, actionId?: string): string {
  if (typeof about === 'string') return `/plot?sheet=${encodeURIComponent(about)}`;
  const action = actionId ? `?do=${encodeURIComponent(actionId)}` : '';
  return `/plot/${about.kind}/${encodeURIComponent(about.id)}${action}`;
}

/** Kept with each sheet's entry in the browser history, so that closing takes all of it away. */
interface SheetEntry {
  /** How many entries the sheet has added so far: a second one while an action is open. */
  depth: number;
  /** Whether the bare plot is right underneath them. */
  onPlot: boolean;
}

/** The entry of the history that the browser is at. */
function whereNow() {
  const { pathname = '/', search } = parsePath(window.location.hash.slice(1));
  const params = new URLSearchParams(search);
  const { kind, id } = matchPath('/plot/:kind/:id', pathname)?.params ?? {};
  const isPlot = matchPath('/plot', pathname) !== null;
  const about = parseTarget(kind, id) ?? (isPlot ? params.get('sheet') : null);
  // React Router's own shape. An address that was typed has none of it.
  const state = window.history.state as { key?: string; usr?: SheetEntry | null } | null;
  const entry = about ? state?.usr : { depth: 0, onPlot: isPlot };
  return {
    /** The same as `useLocation().key`, once that has caught up. */
    key: state?.key ?? 'default',
    /** The sheet's address without its action; null when no sheet is open. */
    sheet: about && sheetPath(about),
    action: params.get('do'),
    depth: entry?.depth ?? 1,
    onPlot: entry?.onPlot ?? false,
  };
}

/** The moves that came in while the browser was going back, which takes it a moment. */
let waiting: (() => void)[] | null = null;

/** What to do when the browser has arrived. */
let onArrival: (() => void) | null = null;
// Added before the router adds its own, which would draw the stop on the way. Capturing would not
// do: Chromium calls the listeners of the window in the order in which they were added.
window.addEventListener('popstate', () => onArrival?.());

/** Makes a move at once, or as soon as the browser has arrived. */
function whenArrived(move: () => void): void {
  if (waiting) waiting.push(move);
  else move();
}

/** Goes back, and then does the rest from there. */
function goBack(navigate: NavigateFunction, steps: number, then: () => void): void {
  waiting = [];
  const arrive = () => {
    clearTimeout(timer);
    onArrival = null;
    const moves = waiting ?? [];
    waiting = null;
    then();
    for (const move of moves) whenArrived(move);
  };
  const timer = setTimeout(arrive, 1000); // in case the browser had nowhere to go back to
  onArrival = arrive;
  navigate(-steps);
}

/** What the shell uses. Features get the part of it that is theirs from `useSheet`. */
export function useSheetNavigation() {
  const navigate = useNavigate();

  /**
   * In place of what the sheet shows now. Only the choices of an action go on top of their own
   * sheet, so that Back returns to it.
   */
  const show = (about: About, action?: string) => {
    const { sheet, action: isChoosing, depth, onPlot } = whereNow();
    const isOnTop = action !== undefined && !isChoosing && sheet === sheetPath(about);
    navigate(sheetPath(about, action), {
      replace: sheet !== null && !isOnTop,
      state: { depth: isOnTop ? depth + 1 : 1, onPlot } satisfies SheetEntry,
    });
  };
  const close = () => {
    const { sheet, depth, onPlot } = whereNow();
    if (!sheet) return;
    // To the plot if that is underneath. Otherwise the plot takes the place of the first entry.
    const steps = onPlot ? depth : depth - 1;
    const toPlot = () => {
      if (whereNow().sheet) navigate('/plot', { replace: true });
    };
    if (steps > 0) goBack(navigate, steps, toPlot);
    else toPlot();
  };

  return {
    open: (about: About, action?: string) =>
      whenArrived(() => {
        if (whereNow().depth > 1) goBack(navigate, 1, () => show(about, action));
        else show(about, action);
      }),

    close: () => whenArrived(close),

    /** Closes one sheet, such as that of something that has gone, unless another is open by now. */
    closeIfAt: (about: About) =>
      whenArrived(() => {
        if (whereNow().sheet === sheetPath(about)) close();
      }),

    /** Goes one level deeper, into an action's choices. Back returns to the sheet. */
    openAction: (from: string, target: MapTarget, action: string) =>
      whenArrived(() => {
        const { key, depth, onPlot } = whereNow();
        if (key !== from) return;
        navigate(sheetPath(target, action), {
          state: { depth: depth + 1, onPlot } satisfies SheetEntry,
        });
      }),

    /** Goes back from the action that is open in this entry to the sheet. */
    closeAction: (from: string, target: MapTarget) =>
      whenArrived(() => {
        const { key, depth } = whereNow();
        if (key !== from) return;
        const toSheet = () => {
          const { sheet, action } = whereNow();
          if (sheet !== sheetPath(target) || action) show(target);
        };
        if (depth > 1) goBack(navigate, 1, toSheet);
        else toSheet();
      }),
  };
}
