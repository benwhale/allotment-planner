import type { AppRoute } from '@/app/extensions';
import { JournalScreen } from './JournalScreen';

export const routes: AppRoute[] = [{ path: '/journal', Component: JournalScreen }];
