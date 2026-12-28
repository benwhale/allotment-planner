import type { Overlay, PlanView, TodayCard } from '@/app/extensions';
import { HowMuchLeft } from './components/HowMuchLeft';
import { SeedsCard, SeedsLine } from './components/SeedsCard';
import { SeedsView } from './components/SeedsView';

export const planViews: PlanView[] = [
  { id: 'seeds', label: 'Seeds', order: 60, Component: SeedsView },
];

export const todayCards: TodayCard[] = [
  { id: 'seeds', order: 60, Component: SeedsCard, Line: SeedsLine },
];

export const overlays: Overlay[] = [{ id: 'seeds-left', order: 60, Component: HowMuchLeft }];
