import type { AppRoute } from '@/app/extensions';
import { InstallScreen } from './components/InstallScreen';
import { SoilScreen } from './components/SoilScreen';
import { WelcomeScreen } from './components/WelcomeScreen';

export const routes: AppRoute[] = [
  { path: '/welcome', Component: WelcomeScreen },
  { path: '/welcome/:step', Component: WelcomeScreen },
  { path: '/install', Component: InstallScreen, besidePlot: 'from-there' },
  { path: '/soil', Component: SoilScreen, besidePlot: 'from-there' },
];
