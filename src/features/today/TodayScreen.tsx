import { Sprout } from 'lucide-react';
import { Screen, useExtensions, useToday } from '@/app/shell';
import { formatDay } from '@/domain/reasons';
import { EmptyState } from '@/ui/EmptyState';

/** The frame of Today. Package U4 fills it; other features add cards through `todayCards`. */
export function TodayScreen() {
  const today = useToday();
  const cards = useExtensions('todayCards');
  return (
    <Screen title="Today" subtitle={formatDay(today)}>
      {cards.map(({ id, Component }) => (
        <Component key={id} />
      ))}
      <EmptyState icon={Sprout} title="No jobs yet">
        Watering, sowing and harvest jobs will show here once planting is ready.
      </EmptyState>
    </Screen>
  );
}
