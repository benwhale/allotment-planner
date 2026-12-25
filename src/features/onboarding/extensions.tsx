import type { SettingsSection, TodayCard } from '@/app/extensions';
import { BackupCard } from './components/BackupCard';
import { InstallHelp } from './components/InstallHelp';
import { SetupCard } from './components/SetupCard';
import { SetupSection } from './components/SetupSection';

/** Below what the day needs, which leaves them the top of the page on a plot with nothing to do. */
export const todayCards: TodayCard[] = [
  { id: 'setup', order: 54, Component: SetupCard },
  { id: 'backup', order: 56, Component: BackupCard },
];

export const settingsSections: SettingsSection[] = [
  {
    id: 'install',
    order: 38,
    title: 'On your home screen',
    Component: () => <InstallHelp hasRecords />,
  },
  { id: 'setup', order: 80, title: 'Set up', Component: SetupSection },
];
