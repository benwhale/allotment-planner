import type { PlanView, TodayCard } from '@/app/extensions';
import { SeedsCard } from './components/SeedsCard';
import { SeedsView } from './components/SeedsView';

export const planViews: PlanView[] = [
  { id: 'seeds', label: 'Seeds', order: 60, Component: SeedsView },
];

export const todayCards: TodayCard[] = [{ id: 'seeds', order: 60, Component: SeedsCard }];
