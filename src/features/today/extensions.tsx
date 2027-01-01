import type { PlanView, PlotPanel, SettingsSection, TodayCard } from '@/app/extensions';
import { FrostCard } from './FrostCard';
import { HarvestCard } from './HarvestCard';
import { JobsCard } from './JobsCard';
import { MonthCard, MonthLine } from './MonthCard';
import { MonthSection } from './MonthSection';
import { RemindersView } from './RemindersView';
import { SheetCard } from './SheetCard';
import { StartCard } from './StartCard';
import { SummaryCard } from './SummaryCard';
import { TimeCard } from './TimeCard';
import { TodayPanel } from './TodayScreen';
import { WaterCard } from './WaterCard';
import { WeatherCard } from './WeatherCard';

/** In between there is room for other features: warnings at 15, suggestions from 55 on. */
export const todayCards: TodayCard[] = [
  { id: 'frost', order: 10, Component: FrostCard },
  { id: 'summary', order: 12, Component: SummaryCard },
  { id: 'weather', order: 20, Component: WeatherCard },
  { id: 'time', order: 25, Component: TimeCard },
  { id: 'water', order: 30, Component: WaterCard },
  { id: 'jobs', order: 40, Component: JobsCard },
  { id: 'harvest', order: 50, Component: HarvestCard },
  { id: 'sheet', order: 54, Component: SheetCard },
  { id: 'month', order: 58, Component: MonthCard, Line: MonthLine },
  { id: 'start', order: 90, Component: StartCard },
];

export const plotPanels: PlotPanel[] = [{ id: 'today', order: 10, Component: TodayPanel }];

export const settingsSections: SettingsSection[] = [
  { id: 'month', order: 82, title: 'Jobs for the month', Component: MonthSection },
];

export const planViews: PlanView[] = [
  {
    id: 'reminders',
    label: 'Phone reminders',
    order: 47,
    under: 'year',
    detail: 'The jobs in your phone’s own calendar, once a week',
    Component: RemindersView,
  },
];
