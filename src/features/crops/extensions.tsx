import type { PlanView } from '@/app/extensions';
import { CropsView } from './components/CropsView';

export const planViews: PlanView[] = [
  { id: 'crops', label: 'Crops', order: 50, Component: CropsView },
];
