import type { AppRoute } from '@/app/extensions';
import { PlotScreen } from './PlotScreen';

/** The sheet opens over this screen at /plot/bed/:id and so on, so the path takes in the rest. */
export const routes: AppRoute[] = [{ path: '/plot/*', Component: PlotScreen }];
