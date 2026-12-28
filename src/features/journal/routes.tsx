import type { AppRoute } from '@/app/extensions';
import { JournalScreen } from './JournalScreen';
import { LogScreen } from './LogScreen';

export const routes: AppRoute[] = [
  { path: '/journal', Component: JournalScreen },
  { path: '/log', Component: LogScreen },
  { path: '/log/:kind', Component: LogScreen },
];
