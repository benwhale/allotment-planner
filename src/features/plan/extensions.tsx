/** My year, and the pages about the whole plot that it leads to. */
import type { PlanView } from '@/app/extensions';
import { CalendarView } from './calendar/CalendarView';
import { RotationView } from './rotation/RotationView';
import { YearView } from './YearView';

export const planViews: PlanView[] = [
  { id: 'year', label: 'My year', order: 10, Component: YearView },
  {
    id: 'calendar',
    label: 'Sowing calendar',
    order: 20,
    under: 'year',
    detail: 'What to sow, plant and pick in each month',
    Component: CalendarView,
  },
  {
    id: 'rotation',
    label: 'Rotation',
    order: 30,
    under: 'year',
    detail: 'What grew in each bed, and what can follow it',
    Component: RotationView,
  },
];
