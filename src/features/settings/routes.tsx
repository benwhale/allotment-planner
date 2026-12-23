import type { AppRoute } from '@/app/extensions';
import { ErrorBoundary, Screen, useExtensions } from '@/app/shell';
import { Card } from '@/ui/Card';

function SettingsScreen() {
  const sections = useExtensions('settingsSections');
  return (
    <Screen title="Settings" back="/today">
      {sections.map(({ id, title, Component }) => (
        <Card key={id} title={title}>
          <ErrorBoundary inline>
            <Component />
          </ErrorBoundary>
        </Card>
      ))}
    </Screen>
  );
}

export const routes: AppRoute[] = [{ path: '/settings', Component: SettingsScreen }];
