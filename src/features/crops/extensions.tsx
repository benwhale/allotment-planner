import type { PlanView } from '@/app/extensions';
import { CropsView } from './components/CropsView';
import { GrowListView } from './components/GrowListView';

export const planViews: PlanView[] = [
  { id: 'list', label: 'Grow list', order: 40, Component: GrowListView },
  { id: 'crops', label: 'Crops', order: 50, Component: CropsView },
];
