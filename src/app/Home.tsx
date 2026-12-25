import { Navigate } from 'react-router';
import { useSetting } from '../db';
import { defaultTab } from './default-tab';
import { useToday } from './shell';

/** The bare address leads to the tab of the season, but to the welcome when the app is new here. */
export function Home() {
  const pinned = useSetting('pinnedTab');
  const checklist = useSetting('onboardingChecklist');
  const today = useToday();
  if (!pinned || !checklist) return null;
  // A plot from before there was a welcome says nothing of it, and is not asked.
  const to = checklist.welcome === false ? '/welcome' : defaultTab(pinned, today);
  return <Navigate to={to} replace />;
}
