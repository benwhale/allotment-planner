import { useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { correctGuesses, db, repo, seedIfEmpty, useSetting } from '../db';
import { isDemoHost } from '../env';
import { Loading } from '../ui/EmptyState';
import { showToast, Toaster } from '../ui/Toast';
import { defaultTab } from './default-tab';
import { ErrorBoundary, ErrorScreen } from './ErrorBoundary';
import { collectRoutes } from './registry';
import { ObjectSheet } from './sheet/ObjectSheet';
import { QuickActions } from './sheet/QuickActions';
import { useToday } from './shell';
import { useShellStore } from './store';
import { TabBar } from './TabBar';
import { useAppearance, useKeepAwake } from './theme';
import { useAppUpdates } from './update';

const routes = collectRoutes();

/** Opens the database: the starter plot on first run, then anything that fell due since last time. */
async function start(): Promise<void> {
  await seedIfEmpty(db, repo);
  await correctGuesses(db, repo);
  await repo.settleLedger();
  // Asks the browser not to clear our data. Settings shows the answer. Not awaited: some browsers
  // put the question to the user, and the app must open meanwhile.
  void navigator.storage?.persist?.().catch(() => false);
}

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
  const { pathname } = useLocation();
  // A mode's buttons take the same room as the tabs, also where there are none.
  const hasBar = useShellStore((s) => !s.tabBarHidden || s.mode !== null);
  const section = pathname.split('/')[1] ?? '';

  // A new screen starts at the top, but opening a sheet over the plot does not move it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the section changes
  useEffect(() => {
    window.scrollTo(0, 0); // newer browsers return a promise here, which must not reach React
  }, [section]);

  return (
    <div
      className="group/shell flex min-h-dvh flex-col has-[>[data-fill]]:h-dvh lg:pl-24"
      data-tabs={hasBar ? 'shown' : 'hidden'}
    >
      {isDemoHost(window.location.hostname) && (
        <p className="bg-amber-soft px-4 py-2 text-center text-small font-semibold text-amber">
          Demo: anything you add here is temporary, and your location is not saved.
        </p>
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
      <QuickActions />
      <Toaster />
    </div>
  );
}

function Home() {
  const pinned = useSetting('pinnedTab');
  const today = useToday();
  return pinned ? <Navigate to={defaultTab(pinned, today)} replace /> : null;
}
