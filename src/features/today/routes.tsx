import type { AppRoute } from '@/app/extensions';
import { LaterScreen, TodayScreen } from './TodayScreen';

export const routes: AppRoute[] = [
  { path: '/today', Component: TodayScreen, besidePlot: 'always' },
  { path: '/today/later', Component: LaterScreen, besidePlot: 'always' },
];
