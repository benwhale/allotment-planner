import type { AppRoute } from '@/app/extensions';
import { ThermometerScreen } from './ThermometerScreen';

export const routes: AppRoute[] = [
  {
    path: '/thermometer',
    Component: ThermometerScreen,
    besidePlot: 'from-there',
    hasForm: true,
  },
];
