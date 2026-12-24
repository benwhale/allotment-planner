/**
 * Where the sheet is in the browser history. Its state is the address: `/plot/bed/<id>`, with
 * `?do=<action id>` while an action's choices are open.
 */
import { type NavigateFunction, parsePath, useNavigate } from 'react-router';
import type { MapTarget } from '../extensions';

export const sheetPath = ({ kind, id }: MapTarget, actionId?: string): string =>
  `/plot/${kind}/${encodeURIComponent(id)}${actionId ? `?do=${encodeURIComponent(actionId)}` : ''}`;

/** Kept with each sheet's entry in the browser history, so that closing takes all of it away. */
interface SheetEntry {
  /** How many entries the sheet has added so far: a second one while an action is open. */
  depth: number;
  /** Whether the bare plot is right underneath them. */
  onPlot: boolean;
}

/**
 * The address at this moment. What is on the screen can be a step behind: a slow phone has yet to
 * draw a tap that comes before the next one, and a slow save ends after the user has moved on.
 */
function whereNow() {
  const { pathname = '/', search } = parsePath(window.location.hash.slice(1));
  const isSheet = /^\/plot\/(bed|tree|structure|area)\//.test(pathname);
  // React Router keeps the state of an entry under `usr`. An address that was typed has none.
  const state = window.history.state as { usr?: SheetEntry | null } | null;
  const entry = isSheet ? state?.usr : { depth: 0, onPlot: pathname === '/plot' };
  return {
    pathname,
    isSheet,
    action: new URLSearchParams(search).get('do'),
    depth: entry?.depth ?? 1,
    onPlot: entry?.onPlot ?? false,
  };
}

/** The moves that came in while the browser was going back, which takes it a moment. */
let waiting: (() => void)[] | null = null;

/** Makes a move at once, or as soon as the browser has arrived. It must look where it is then. */
function whenArrived(move: () => void): void {
  if (waiting) waiting.push(move);
  else move();
}

/** Goes back, and then does the rest from there. */
function goBack(navigate: NavigateFunction, steps: number, then: () => void): void {
  waiting = [];
  const arrive = () => {
    clearTimeout(timer);
    window.removeEventListener('popstate', arrive);
    const moves = waiting ?? [];
    waiting = null;
    then();
    for (const move of moves) whenArrived(move);
  };
  const timer = setTimeout(arrive, 1000); // in case the browser had nowhere to go back to
  window.addEventListener('popstate', arrive);
  navigate(-steps);
}

/** What the shell uses. Features get the part of it that is theirs from `useSheet`. */
export function useSheetNavigation() {
  const navigate = useNavigate();

  const show = (target: MapTarget, action?: string) => {
    const { isSheet, onPlot } = whereNow();
    navigate(sheetPath(target, action), {
      replace: isSheet,
      state: { depth: 1, onPlot } satisfies SheetEntry,
    });
  };
  const close = () => {
    const { isSheet, depth, onPlot } = whereNow();
    if (!isSheet) return;
    // To the plot if that is underneath. Otherwise the plot takes the place of the first entry.
    const steps = onPlot ? depth : depth - 1;
    const toPlot = () => {
      if (whereNow().isSheet) navigate('/plot', { replace: true });
    };
    if (steps > 0) goBack(navigate, steps, toPlot);
    else toPlot();
  };

  return {
    open: (target: MapTarget, action?: string) =>
      whenArrived(() => {
        if (whereNow().depth > 1) goBack(navigate, 1, () => show(target, action));
        else show(target, action);
      }),

    close: () => whenArrived(close),

    /** Closes the sheet of something that has gone, unless it shows something else by now. */
    closeIfAt: (target: MapTarget) =>
      whenArrived(() => {
        if (whereNow().pathname === sheetPath(target)) close();
      }),

    /** Goes one level deeper, into an action's choices. Back returns to the sheet. */
    openAction: (target: MapTarget, action: string) =>
      whenArrived(() => {
        const now = whereNow();
        if (now.pathname !== sheetPath(target) || now.action) return;
        navigate(sheetPath(target, action), {
          state: { depth: now.depth + 1, onPlot: now.onPlot } satisfies SheetEntry,
        });
      }),

    /** Goes back from an action to its sheet, unless that action was left some other way. */
    closeAction: (target: MapTarget, action: string) =>
      whenArrived(() => {
        const { pathname, action: openNow, depth } = whereNow();
        if (pathname !== sheetPath(target) || openNow !== action) return;
        const toSheet = () => {
          if (whereNow().pathname !== pathname || depth === 1) show(target);
        };
        if (depth > 1) goBack(navigate, 1, toSheet);
        else toSheet();
      }),
  };
}
