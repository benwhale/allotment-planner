import { FlaskConical } from 'lucide-react';
import { useEffect, useState } from 'react';
import { HashRouter, matchPath, Route, Routes, useLocation } from 'react-router';
import { isDemoHost } from '../env';
import { Loading } from '../ui/EmptyState';
import { Notice } from '../ui/Notice';
import { COMPUTER, useScreen } from '../ui/screen';
import { showToast, Toaster } from '../ui/Toast';
import { BesidePlot, plotOf, useHasPlot } from './BesidePlot';
import { ErrorBoundary, ErrorScreen } from './ErrorBoundary';
import { Home } from './Home';
import { collectRoutes, extensions } from './registry';
import { pageOf, useScrollPlace, useSteadyPage } from './scroll';
import { SheetLift } from './sheet/height';
import { ObjectSheet } from './sheet/ObjectSheet';
import { QuickActions } from './sheet/QuickActions';
import { start } from './start';
import { useShellStore } from './store';
import { TabBar } from './TabBar';
import { useSingleTaps } from './taps';
import { useAppearance, useKeepAwake } from './theme';
import { useTitleFocus } from './title-focus';
import { useAppUpdates } from './update';

const routes = collectRoutes();
const Plot = plotOf(routes);

let started: Promise<void> | undefined;

export function App() {
  const [state, setState] = useState<'opening' | 'ready' | Error>('opening');
  useEffect(() => {
    started ??= start();
    started.then(
      () => setState('ready'),
      (e: unknown) => setState(e instanceof Error ? e : new Error(String(e))),
    );
  }, []);

  if (state instanceof Error) return <ErrorScreen error={state} />;
  if (state === 'opening') {
    return (
      <div className="mx-auto max-w-2xl p-4 pt-24">
        <Loading label="Opening your plot" />
      </div>
    );
  }
  return (
    <HashRouter>
      <ErrorBoundary resetKey="shell">
        <Shell />
      </ErrorBoundary>
    </HashRouter>
  );
}

/** The last resort for a save or an action that failed without anything saying so. */
function useFailureToast() {
  useEffect(() => {
    const onRejection = ({ reason }: PromiseRejectionEvent) => {
      if (reason instanceof DOMException && reason.name === 'AbortError') return;
      showToast({
        id: 'failure',
        title: 'That didn’t work',
        detail: 'Your last change may not have been saved. Please try again.',
      });
    };
    window.addEventListener('unhandledrejection', onRejection);
    return () => window.removeEventListener('unhandledrejection', onRejection);
  }, []);
}

function Shell() {
  useFailureToast();
  useAppearance();
  useKeepAwake();
  useAppUpdates();
  useSteadyPage();
  useSingleTaps();
  const { pathname } = useLocation();
  // A mode's buttons take the same room as the tabs, also where there are none.
  const hasBar = useShellStore((s) => !s.tabBarHidden || s.mode !== null);
  const section = pathname.split('/')[1] ?? '';

  const isComputer = useScreen(COMPUTER);
  const route = routes.find(({ path }) => matchPath(path, pathname));
  const hasPlot = useHasPlot(route, isComputer);

  const page = pageOf(pathname);
  // With a page beside the plot, what scrolls in the window is the plot as a list.
  useScrollPlace(hasPlot ? pageOf('/plot') : page);
  useTitleFocus(page);

  return (
    <div
      className="group/shell flex min-h-dvh flex-col pr-(--chrome-right) pl-(--chrome-left) has-[>[data-fill]]:h-dvh"
      data-tabs={hasBar ? 'shown' : 'hidden'}
    >
      {isDemoHost(window.location.hostname) && (
        <div className="px-4 pb-3">
          <Notice icon={FlaskConical} title="Demo">
            Anything you add here is temporary, and your location is not saved.
          </Notice>
        </div>
      )}
      <ErrorBoundary resetKey={section}>
        <Routes>
          <Route index element={<Home />} />
          {routes.map((one) => (
            <Route
              key={one.path}
              path={one.path}
              element={<BesidePlot route={one} Plot={Plot} hasPlot={hasPlot} />}
            />
          ))}
          <Route path="*" element={<Home />} />
        </Routes>
      </ErrorBoundary>
      <TabBar hasPlot={hasPlot} />
      <ObjectSheet />
      <SheetLift />
      <QuickActions />
      {extensions().overlays.map(({ id, Component }) => (
        <ErrorBoundary key={id} inline resetKey={section}>
          <Component />
        </ErrorBoundary>
      ))}
      <Toaster />
    </div>
  );
}
