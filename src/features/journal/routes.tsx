import type { AppRoute } from '@/app/extensions';
import { JournalScreen } from './JournalScreen';
import { LogScreen } from './LogScreen';

export const routes: AppRoute[] = [
  { path: '/journal', Component: JournalScreen },
  { path: '/log', Component: LogScreen, besidePlot: 'from-there' },
  { path: '/log/:kind', Component: LogScreen, besidePlot: 'from-there', hasForm: true },
];
