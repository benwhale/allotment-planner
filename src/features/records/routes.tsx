import type { AppRoute } from '@/app/extensions';
import { RecordsScreen } from './RecordsScreen';

export const routes: AppRoute[] = [{ path: '/settings/records', Component: RecordsScreen }];
