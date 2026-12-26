/** The views of Plan that show the whole plot at once. */
import type { PlanView } from '@/app/extensions';
import { TimelineView } from './timeline/TimelineView';

export const planViews: PlanView[] = [
  { id: 'timeline', label: 'Timeline', order: 10, Component: TimelineView },
];
