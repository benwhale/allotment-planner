import type { AppRoute } from '@/app/extensions';
import { LaterScreen, TodayScreen } from './TodayScreen';

export const routes: AppRoute[] = [
  { path: '/today', Component: TodayScreen },
  { path: '/today/later', Component: LaterScreen },
];
