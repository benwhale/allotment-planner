import type { AppRoute } from '@/app/extensions';
import { PlantingScreen } from './components/PlantingScreen';

export const routes: AppRoute[] = [{ path: '/planting/:id', Component: PlantingScreen }];
