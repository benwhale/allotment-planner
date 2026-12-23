import type { AppRoute } from '@/app/extensions';
import { PlanScreen } from './PlanScreen';

/** Each view has its own address: /plan/rotation. */
export const routes: AppRoute[] = [
  { path: '/plan', Component: PlanScreen },
  { path: '/plan/:view', Component: PlanScreen },
];
