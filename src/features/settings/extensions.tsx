import type { SettingsSection } from '@/app/extensions';
import { AboutSection } from './AboutSection';
import { BackupSection } from './BackupSection';
import { DisplaySection } from './DisplaySection';
import { HouseholdSection } from './HouseholdSection';
import { LocationSection } from './LocationSection';
import { SyncSection } from './SyncSection';
import { WateringSection } from './WateringSection';

/** Other features add theirs in between: weather and frost dates belong near 15. */
export const settingsSections: SettingsSection[] = [
  { id: 'location', order: 10, title: 'Where your plot is', Component: LocationSection },
  { id: 'household', order: 18, title: 'Who you grow for', Component: HouseholdSection },
  { id: 'watering', order: 20, title: 'Watering', Component: WateringSection },
  { id: 'display', order: 30, title: 'Display', Component: DisplaySection },
  { id: 'sync', order: 35, title: 'Your other devices', Component: SyncSection },
  { id: 'backup', order: 40, title: 'Backup', Component: BackupSection },
  { id: 'about', order: 90, title: 'About', Component: AboutSection },
];
