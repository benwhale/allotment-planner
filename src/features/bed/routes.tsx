import type { AppRoute } from '@/app/extensions';
import { BeforeScreen } from './rotation/BeforeScreen';

/** With the rotation in Plan, which leads to it. */
export const routes: AppRoute[] = [{ path: '/plan/before', Component: BeforeScreen }];
