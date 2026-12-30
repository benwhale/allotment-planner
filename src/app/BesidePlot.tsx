import { type ComponentType, createContext, useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { localKey } from '../env';
import { ErrorBoundary } from './ErrorBoundary';
import type { AppRoute } from './extensions';

const PLOT = '/plot/*';

/** Whether a page stands in the column beside the plot, where a `<Screen>` is a panel. */
const InColumn = createContext(false);
export const useIsInColumn = (): boolean => useContext(InColumn);

/** Whether a form stands beside the plot, for the plot to know. */
const FormBeside = createContext(false);
export const useIsFormBeside = (): boolean => useContext(FormBeside);

/** Which entries of the history had the plot in sight, for going back and forward and for a reload. */
const KEPT = localKey('beside-plot');
const known = new Map<string, boolean>(readKnown());

function readKnown(): [string, boolean][] {
  try {
    return JSON.parse(sessionStorage.getItem(KEPT) ?? '[]');
  } catch {
    return [];
  }
}

function remember(entry: string, hasPlot: boolean): void {
  known.set(entry, hasPlot);
  try {
    sessionStorage.setItem(KEPT, JSON.stringify([...known].slice(-100)));
  } catch {
    // Without room for it, a reload starts with the plot.
  }
}

/**
 * Whether the page at this address has the plot beside it, on a computer. One that opens from other
 * places too stands beside the plot only when that was in sight already: from the Journal it would
 * be the plot that jumps in.
 */
export function useHasPlot(route: AppRoute | undefined, isComputer: boolean): boolean {
  const { key, pathname } = useLocation();
  // Every address that was typed has the same key.
  const entry = `${key} ${pathname}`;
  // An app that is opened at such an address starts with the plot.
  const [before, setBefore] = useState({ entry: '', hasPlot: true });
  const hasPlot =
    route?.path === PLOT ||
    route?.besidePlot === 'always' ||
    (route?.besidePlot === 'from-there' && (known.get(entry) ?? before.hasPlot));
  const isNew = before.entry !== entry;
  if (isNew) setBefore({ entry, hasPlot });
  const has = isNew ? hasPlot : before.hasPlot;
  useEffect(() => {
    remember(entry, has);
  }, [entry, has]);
  return has && (isComputer || route?.path === PLOT);
}

/**
 * A page, and on a computer the plot with the page beside it. The plot is the same one from address
 * to address, so it stays exactly as it is while pages come and go in its column.
 */
export function BesidePlot({
  route,
  Plot,
  hasPlot,
}: {
  route: AppRoute;
  Plot: ComponentType | undefined;
  hasPlot: boolean;
}) {
  const Page = route.path === PLOT ? undefined : route.Component;
  return (
    <>
      {hasPlot && Plot && (
        <FormBeside value={route.hasForm ?? false}>
          <Plot />
        </FormBeside>
      )}
      {Page && (
        <InColumn value={hasPlot}>
          <ErrorBoundary resetKey={route.path}>
            <Page />
          </ErrorBoundary>
        </InColumn>
      )}
    </>
  );
}

export const plotOf = (routes: readonly AppRoute[]) =>
  routes.find(({ path }) => path === PLOT)?.Component;
