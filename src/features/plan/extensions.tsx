/** The views of Plan that show the whole plot at once. */
import type { PlanView } from '@/app/extensions';
import { CalendarView } from './calendar/CalendarView';
import { RotationView } from './rotation/RotationView';
import { TimelineView } from './timeline/TimelineView';

export const planViews: PlanView[] = [
  { id: 'timeline', label: 'Timeline', order: 10, Component: TimelineView },
  { id: 'calendar', label: 'Calendar', order: 20, Component: CalendarView },
  { id: 'rotation', label: 'Rotation', order: 30, Component: RotationView },
];
