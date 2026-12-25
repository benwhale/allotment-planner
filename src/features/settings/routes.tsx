import type { AppRoute } from '@/app/extensions';
import { ErrorBoundary, Screen, useExtensions } from '@/app/shell';
import { Card } from '@/ui/Card';

function SettingsScreen() {
  const sections = useExtensions('settingsSections');
  return (
    <Screen title="Settings" back="/today">
      {sections.map(({ id, title, Component }) => (
        // `/settings#id` opens here, clear of the status bar.
        <div key={id} id={id} className="scroll-mt-[calc(env(safe-area-inset-top)+0.5rem)]">
          <Card title={title}>
            <ErrorBoundary inline>
              <Component />
            </ErrorBoundary>
          </Card>
        </div>
      ))}
    </Screen>
  );
}

export const routes: AppRoute[] = [{ path: '/settings', Component: SettingsScreen }];
