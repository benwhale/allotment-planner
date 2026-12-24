import { ErrorBoundary, Screen, useExtensions, useToday } from '@/app/shell';
import { formatDay } from '@/domain/reasons';
import { Loading } from '@/ui/EmptyState';
import { DayContext, useWorkedOutDay } from './day';
import { useHeld } from './use-held';

/** What needs doing today. Its blocks are cards, so that other features can add theirs. */
export function TodayScreen() {
  const today = useToday();
  const cards = useExtensions('todayCards');
  const [day, ticks] = useHeld(useWorkedOutDay());
  return (
    <Screen title="Today" subtitle={formatDay(today)}>
      {day ? (
        <DayContext value={{ ...day, ticks }}>
          {cards.map(({ id, Component }) => (
            <ErrorBoundary key={id} inline>
              <Component />
            </ErrorBoundary>
          ))}
        </DayContext>
      ) : (
        <Loading label="Working out the day" />
      )}
    </Screen>
  );
}
