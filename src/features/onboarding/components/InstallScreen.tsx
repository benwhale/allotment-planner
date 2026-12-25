import { Screen } from '@/app/shell';
import { InstallHelp } from './InstallHelp';

export function InstallScreen() {
  return (
    <Screen title="On your home screen" back="/settings">
      <InstallHelp hasRecords />
    </Screen>
  );
}
