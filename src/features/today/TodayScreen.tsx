import type { ReactNode } from 'react';
import { Navigate, useNavigate } from 'react-router';
import type { TodayCard } from '@/app/extensions';
import {
  ErrorBoundary,
  Screen,
  StandingPanel,
  useExtensions,
  useIsComputer,
  useToday,
} from '@/app/shell';
import { formatDay } from '@/domain/reasons';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { LogIcon, TodayIcon } from '@/ui/icons';
import { DayContext, useWorkedOutDay } from './day';
import { useHeld } from './use-held';

const LATER = '/today/later';
const LATER_TITLE = 'No hurry';

/** What needs doing today. Its blocks are cards, so that other features can add theirs. */
export function TodayScreen() {
  const today = useToday();
  // It is beside the plot there.
  if (useIsComputer()) return <Navigate to="/plot" replace />;
  return (
    <Screen title="Today" subtitle={formatDay(today)} foot={<LogButton />}>
      <TodayList />
    </Screen>
  );
}

/** The same beside the map, on a computer. */
export function TodayPanel() {
  const today = useToday();
  return (
    <StandingPanel title="Today" subtitle={formatDay(today)} foot={<LogButton />}>
      <TodayList />
    </StandingPanel>
  );
}

function LogButton() {
  const navigate = useNavigate();
  return (
    <Button block icon={LogIcon} onClick={() => navigate('/log', { state: { depth: 1 } })}>
      Log something you’ve done
    </Button>
  );
}

function TodayList() {
  const navigate = useNavigate();
  const cards = useExtensions('todayCards');
  return (
    <Day>
      <Cards cards={cards.filter(({ Line }) => !Line)} />
      {/* Only the lines themselves know whether they have anything to say. */}
      <div className="has-[[data-lines]:empty]:hidden">
        <Card>
          <List label={LATER_TITLE}>
            <ListRow
              title={LATER_TITLE}
              detail={
                <span data-lines className="flex flex-wrap gap-x-1">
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
      </div>
    </Day>
  );
}

/** What has no day, so that the list of the day is not buried in it. */
export function LaterScreen() {
  const cards = useExtensions('todayCards');
  return (
    <Screen title={LATER_TITLE} subtitle="None of this is ever late." back="/today">
      <Day>
        <div className="peer flex flex-col gap-4 empty:hidden">
          <Cards cards={cards.filter(({ Line }) => Line)} />
        </div>
        <div className="hidden peer-empty:block">
          <EmptyState icon={TodayIcon} title="Nothing here just now">
            Things to set up, jobs of the month, seed to order and free ground show here.
          </EmptyState>
        </div>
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
