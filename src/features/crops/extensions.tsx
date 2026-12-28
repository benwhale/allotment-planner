import type { PlanView } from '@/app/extensions';
import { CropsView } from './components/CropsView';
import { GrowListView } from './components/GrowListView';

export const planViews: PlanView[] = [
  {
    id: 'list',
    label: 'Grow list',
    order: 15,
    under: 'year',
    detail: 'Everything you want to grow, with or without a bed',
    Component: GrowListView,
  },
  { id: 'crops', label: 'Crops', order: 50, Component: CropsView },
];
