/**
 * Where the sheet is in the browser history. Its state is the address: `/plot/bed/<id>`, with
 * `?do=<action id>` while an action's choices are open, or `/plot?sheet=<name>` for a sheet about the
 * plot as a whole, such as View. With `?tool=<id>` a tool of the map is on. Some of them stay on under
 * the sheets that open over them, and those keep it in their address.
 *
 * What is on the screen can be a step behind the address: a slow phone has yet to draw the last
 * tap when the next one comes, and a slow save ends after the user has moved on. So every move
 * looks at the address when it is made, and a tap says which entry of the history it was made in.
 */
import { matchPath, type NavigateFunction, parsePath, useNavigate } from 'react-router';
import type { MapTarget } from '../extensions';
import { extensions } from '../registry';
import { parseTarget } from './records';

/** What a sheet is about: one thing on the plot, or the plot as a whole, by the name of the sheet. */
type About = MapTarget | string;

export function sheetPath(
  about: About,
  actionId?: string,
  tool?: string | null,
  params?: Record<string, string>,
): string {
  if (typeof about === 'string') return pathWith('/plot', { tool, sheet: about });
  const path = `/plot/${about.kind}/${encodeURIComponent(about.id)}`;
  return pathWith(path, { tool, do: actionId, ...params });
}

/** The plot without a sheet, and with a tool that is on. */
const plotPath = (tool: string | null) => pathWith('/plot', { tool });

function pathWith(path: string, params: Record<string, string | null | undefined>): string {
  const query = Object.entries(params).flatMap(([name, value]) =>
    value ? [`${name}=${encodeURIComponent(value)}`] : [],
  );
  return query.length > 0 ? `${path}?${query.join('&')}` : path;
}

/** Kept with each of these entries in the browser history, so that closing takes all of it away. */
interface Entry {
  /** How many entries the sheet has added so far: a second one while an action is open. */
  depth: number;
  /** Whether the plot without a sheet is right underneath them. */
  onPlot: boolean;
  /** Whether the plot without a tool is right underneath the entry in which the tool came on. */
  toolOnPlot?: boolean;
}

/** A page in the column beside the plot is as good as the plot: closing a sheet goes back to it. */
const isBesidePlot = () => document.querySelector('[data-panel-page]') !== null;

/** The entry of the history that the browser is at. */
function whereNow() {
  const { pathname = '/', search } = parsePath(window.location.hash.slice(1));
  const params = new URLSearchParams(search);
  const { kind, id } = matchPath('/plot/:kind/:id', pathname)?.params ?? {};
  const isPlot = matchPath('/plot', pathname) !== null;
  const about = parseTarget(kind, id) ?? (isPlot ? params.get('sheet') : null);
  // React Router's own shape. An address that was typed has none of it.
  const state = window.history.state as { key?: string; usr?: Entry | null } | null;
  const entry = state?.usr;
  return {
    /** The same as `useLocation().key`, once that has caught up. */
    key: state?.key ?? 'default',
    tool: params.get('tool'),
    about,
    /** The sheet's address without its action or a tool; null when no sheet is open. */
    sheet: about && sheetPath(about),
    action: params.get('do'),
    depth: about ? (entry?.depth ?? 1) : 0,
    onPlot: about ? (entry?.onPlot ?? false) : isPlot || isBesidePlot(),
    toolOnPlot: entry?.toolOnPlot ?? false,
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

/** The tool that is on, if it stays on when a sheet opens or closes. */
function toolToKeep(): string | null {
  const { tool } = whereNow();
  if (!tool) return null;
  const isKept = extensions().mapTools.some((t) => t.id === tool && t.staysUnderSheets);
  return isKept ? tool : null;
}

/** How far it is back to the plot without a sheet, or else to the first entry of the sheet. */
const stepsToPlot = ({ depth, onPlot }: Pick<Entry, 'depth' | 'onPlot'>) =>
  onPlot ? depth : Math.max(0, depth - 1);

/** What the shell uses. Features get the part of it that is theirs from `useSheet`. */
export function useSheetNavigation() {
  const navigate = useNavigate();

  /** Goes that far back and then does the rest, or does it at once. */
  const goDown = (steps: number, then: () => void) => {
    if (steps > 0) goBack(navigate, steps, then);
    else then();
  };

  /**
   * In place of what the sheet shows now. Only the choices of an action go on top of their own
   * sheet, so that Back returns to it.
   */
  const show = (about: About, action?: string, params?: Record<string, string>) => {
    const { sheet, action: isChoosing, depth, onPlot, toolOnPlot } = whereNow();
    const isOnTop = action !== undefined && !isChoosing && sheet === sheetPath(about);
    navigate(sheetPath(about, action, toolToKeep(), params), {
      replace: sheet !== null && !isOnTop,
      state: { depth: isOnTop ? depth + 1 : 1, onPlot, toolOnPlot } satisfies Entry,
    });
  };
  const close = () => {
    const now = whereNow();
    if (!now.sheet) return;
    const tool = toolToKeep();
    // To the plot if that is underneath. Otherwise the plot takes the place of the first entry.
    goDown(stepsToPlot(now), () => {
      if (whereNow().sheet) navigate(plotPath(tool), { replace: true });
    });
  };

  return {
    open: (about: About, action?: string, params?: Record<string, string>) =>
      whenArrived(() => {
        if (whereNow().depth > 1) goBack(navigate, 1, () => show(about, action, params));
        else show(about, action, params);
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
        const { key, depth, onPlot, toolOnPlot } = whereNow();
        if (key !== from) return;
        navigate(sheetPath(target, action, toolToKeep()), {
          state: { depth: depth + 1, onPlot, toolOnPlot } satisfies Entry,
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

    /**
     * Switches a tool on that stays on under sheets. It goes in between the plot and the sheet that
     * is open, so that Back closes the sheet first and then leaves the tool.
     */
    openTool: (id: string) =>
      whenArrived(() => {
        const now = whereNow();
        const { about } = now;
        if (now.tool === id) return;
        goDown(stepsToPlot(now), () => {
          const toolOnPlot = whereNow().sheet === null;
          navigate(plotPath(id), {
            replace: !toolOnPlot,
            state: { depth: 0, onPlot: true, toolOnPlot } satisfies Entry,
          });
          if (!about) return;
          navigate(sheetPath(about, undefined, id), {
            state: { depth: 1, onPlot: true, toolOnPlot } satisfies Entry,
          });
        });
      }),

    /** Back to the plot without a tool, from whatever sheet is open over it. */
    leaveTool: () =>
      whenArrived(() => {
        const now = whereNow();
        if (!now.tool) return;
        goDown(stepsToPlot(now) + (now.onPlot && now.toolOnPlot ? 1 : 0), () => {
          if (whereNow().tool) navigate(plotPath(null), { replace: true });
        });
      }),
  };
}
