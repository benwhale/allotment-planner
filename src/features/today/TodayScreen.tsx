import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import type { TodayCard } from '@/app/extensions';
import { ErrorBoundary, Screen, useExtensions, useToday } from '@/app/shell';
import { formatDay } from '@/domain/reasons';
import { Card, List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { DayContext, useWorkedOutDay } from './day';
import { useHeld } from './use-held';

const LATER = '/today/later';
const LATER_TITLE = 'No hurry';

/** What needs doing today. Its blocks are cards, so that other features can add theirs. */
export function TodayScreen() {
  const today = useToday();
  const navigate = useNavigate();
  const cards = useExtensions('todayCards');
  return (
    <Screen title="Today" subtitle={formatDay(today)}>
      <Day>
        <Cards cards={cards.filter(({ Line }) => !Line)} />
        <Card>
          <List label={LATER_TITLE}>
            <ListRow
              title={LATER_TITLE}
              detail={
                <span className="flex flex-wrap gap-x-1">
                  {cards.map(
                    ({ id, Line }) =>
                      Line && (
                        <ErrorBoundary key={id} inline>
                          <Line />
                        </ErrorBoundary>
                      ),
                  )}
                </span>
              }
              onSelect={() => navigate(LATER)}
            />
          </List>
        </Card>
      </Day>
    </Screen>
  );
}

/** What has no day, so that the list of the day is not buried in it. */
export function LaterScreen() {
  const cards = useExtensions('todayCards');
  return (
    <Screen title={LATER_TITLE} subtitle="None of this is ever late." back="/today">
      <Day>
        <Cards cards={cards.filter(({ Line }) => Line)} />
      </Day>
    </Screen>
  );
}

function Day({ children }: { children: ReactNode }) {
  const [day, ticks] = useHeld(useWorkedOutDay());
  if (!day) return <Loading label="Working out the day" />;
  return <DayContext value={{ ...day, ticks }}>{children}</DayContext>;
}

const Cards = ({ cards }: { cards: readonly TodayCard[] }) =>
  cards.map(({ id, Component }) => (
    <ErrorBoundary key={id} inline>
      <Component />
    </ErrorBoundary>
  ));
