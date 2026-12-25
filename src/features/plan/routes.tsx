import type { AppRoute } from '@/app/extensions';
import { DraftScreen } from './draft/DraftScreen';
import { PlanScreen } from './PlanScreen';

/** Each view has its own address: /plan/rotation. */
export const routes: AppRoute[] = [
  { path: '/plan', Component: PlanScreen },
  { path: '/plan/draft', Component: DraftScreen },
  { path: '/plan/:view', Component: PlanScreen },
];
