import { FlaskConical } from 'lucide-react';
import { useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { useSetting } from '../db';
import { isDemoHost } from '../env';
import { Loading } from '../ui/EmptyState';
import { Notice } from '../ui/Notice';
import { showToast, Toaster } from '../ui/Toast';
import { defaultTab } from './default-tab';
import { ErrorBoundary, ErrorScreen } from './ErrorBoundary';
import { collectRoutes, extensions } from './registry';
import { useScrollPlace, useSteadyPage } from './scroll';
import { SheetLift } from './sheet/height';
import { ObjectSheet } from './sheet/ObjectSheet';
import { QuickActions } from './sheet/QuickActions';
import { useToday } from './shell';
import { start } from './start';
import { useShellStore } from './store';
import { TabBar } from './TabBar';
import { useSingleTaps } from './taps';
import { useAppearance, useKeepAwake } from './theme';
import { useAppUpdates } from './update';

const routes = collectRoutes();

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

  // A sheet over the plot has an address of its own, but it is not another page.
  useScrollPlace(section === 'plot' ? section : pathname);

  return (
    <div
      className="group/shell flex min-h-dvh flex-col has-[>[data-fill]]:h-dvh lg:pl-24"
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
          {routes.map(({ path, Component }) => (
            <Route key={path} path={path} element={<Component />} />
          ))}
          <Route path="*" element={<Home />} />
        </Routes>
      </ErrorBoundary>
      <TabBar />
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

/** The bare address leads to the tab of the season, but to the welcome when the app is new here. */
function Home() {
  const pinned = useSetting('pinnedTab');
  const checklist = useSetting('onboardingChecklist');
  const today = useToday();
  if (!pinned || !checklist) return null;
  const to = checklist.welcome === false ? '/welcome' : defaultTab(pinned, today);
  return <Navigate to={to} replace />;
}
