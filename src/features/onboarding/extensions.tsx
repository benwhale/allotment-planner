import type { SettingsSection, TodayCard } from '@/app/extensions';
import { BackupCard, BackupLine } from './components/BackupCard';
import { InstallHelp } from './components/InstallHelp';
import { SetupCard, SetupLine } from './components/SetupCard';
import { SetupSection } from './components/SetupSection';

/** Neither has a day, so they are behind the last row of Today. */
export const todayCards: TodayCard[] = [
  { id: 'setup', order: 54, Component: SetupCard, Line: SetupLine },
  { id: 'backup', order: 56, Component: BackupCard, Line: BackupLine },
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
