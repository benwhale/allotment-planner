import type { AppRoute } from '@/app/extensions';
import { Screen } from '@/app/shell';

export const routes: AppRoute[] = [
  {
    path: '/example',
    Component: () => (
      <Screen title="Example" back="/today">
        This screen came from the example feature.
      </Screen>
    ),
  },
];
