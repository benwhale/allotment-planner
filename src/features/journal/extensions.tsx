/**
 * The journal: warnings on Today, "Log" and "Problems and notes" in the sheet of a bed or tree, and
 * the file of photos in Settings. The tab itself is in `routes.tsx`.
 */
import type { SettingsSection, SheetAction, SheetSection, TodayCard } from '@/app/extensions';
import { LogIcon } from '@/ui/icons';
import { AlertsCard } from './alerts/AlertsCard';
import { HistorySection } from './components/HistorySection';
import { LogAction } from './components/LogChoice';
import { PhotosSection } from './components/PhotosSection';

export const todayCards: TodayCard[] = [{ id: 'alerts', order: 15, Component: AlertsCard }];

export const sheetActions: SheetAction[] = [
  {
    id: 'log',
    // Between 'Watered' and 'Plant': it is asked for more often than a new planting.
    order: 15,
    appliesTo: ['bed', 'tree'],
    label: 'Log',
    icon: LogIcon,
    Component: LogAction,
  },
];

export const sheetSections: SheetSection[] = [
  {
    id: 'history',
    order: 50,
    appliesTo: ['bed', 'tree'],
    title: 'Problems and notes',
    Component: HistorySection,
  },
];

export const settingsSections: SettingsSection[] = [
  { id: 'photos', order: 42, title: 'Photos', Component: PhotosSection },
];
