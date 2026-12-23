import { Sprout } from 'lucide-react';
import { ErrorBoundary, Screen, useExtensions, useToday } from '@/app/shell';
import { formatDay } from '@/domain/reasons';
import { EmptyState } from '@/ui/EmptyState';

/** The frame of Today. Package U4 fills it; other features add cards through `todayCards`. */
export function TodayScreen() {
  const today = useToday();
  const cards = useExtensions('todayCards');
  return (
    <Screen title="Today" subtitle={formatDay(today)}>
      {cards.map(({ id, Component }) => (
        <ErrorBoundary key={id} inline>
          <Component />
        </ErrorBoundary>
      ))}
      <EmptyState icon={Sprout} title="No jobs yet">
        Watering, sowing and harvest jobs will show here once planting is ready.
      </EmptyState>
    </Screen>
  );
}
