import type { TodayCard } from '@/app/extensions';
import { FrostCard } from './FrostCard';
import { HarvestCard } from './HarvestCard';
import { JobsCard } from './JobsCard';
import { StartCard } from './StartCard';
import { SummaryCard } from './SummaryCard';
import { WaterCard } from './WaterCard';
import { WeatherCard } from './WeatherCard';

/** In between there is room for other features: warnings at 15, suggestions from 55 on. */
export const todayCards: TodayCard[] = [
  { id: 'frost', order: 10, Component: FrostCard },
  { id: 'summary', order: 12, Component: SummaryCard },
  { id: 'weather', order: 20, Component: WeatherCard },
  { id: 'water', order: 30, Component: WaterCard },
  { id: 'jobs', order: 40, Component: JobsCard },
  { id: 'harvest', order: 50, Component: HarvestCard },
  { id: 'start', order: 90, Component: StartCard },
];
