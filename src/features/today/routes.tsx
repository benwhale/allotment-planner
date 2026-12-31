import type { AppRoute } from '@/app/extensions';
import { SheetScreen } from './SheetScreen';
import { LaterScreen, TodayScreen } from './TodayScreen';

export const routes: AppRoute[] = [
  { path: '/today', Component: TodayScreen, besidePlot: 'always' },
  { path: '/today/later', Component: LaterScreen, besidePlot: 'always' },
  { path: '/today/sheet', Component: SheetScreen, besidePlot: 'from-there' },
];
