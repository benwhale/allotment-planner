import { CalendarRange, Search } from 'lucide-react';
import { useNavigate, useParams } from 'react-router';
import { ErrorBoundary, Screen, useExtensions, useIsComputer } from '@/app/shell';
import { IconButton } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { CROPS } from './draft/paths';

/** Plan has two views, My year and Crops, and the pages that My year leads to. */
export function PlanScreen() {
  const all = useExtensions('planViews');
  const { view } = useParams();
  const isComputer = useIsComputer();
  const navigate = useNavigate();
  const views = all.filter(({ under }) => !under);
  const current = all.find((v) => v.id === view) ?? views[0];
  if (!current) {
    return (
      <Screen title="Plan">
        <EmptyState icon={CalendarRange} title="Nothing planned yet">
          Your year will show here.
        </EmptyState>
      </Screen>
    );
  }
  const shown = (
    <ErrorBoundary key={current.id} inline>
      <current.Component />
    </ErrorBoundary>
  );
  if (current.under === 'year') {
    return (
      <Screen title={current.label} back="/plan" wide>
        {shown}
      </Screen>
    );
  }
  const tab = current.under ?? current.id;
  const parts = all.filter(({ id, under }) => id === tab || under === tab);
  const go = (id: string) => navigate(`/plan/${id}`, { replace: true });
  const choice = (
    <SegmentedControl
      label="View"
      value={tab}
      options={views.map(({ id, label }) => ({ value: id, label }))}
      onChange={go}
    />
  );
  return (
    <Screen
      title="Plan"
      wide
      aside={
        <>
          {current.id !== 'crops' && (
            <IconButton icon={Search} label="Find a crop" onClick={() => navigate(CROPS)} />
          )}
          {/* In the title bar, which leaves the page to the year. */}
          {isComputer && <div className="w-72">{choice}</div>}
        </>
      }
    >
      <div className="flex max-w-2xl flex-col gap-[inherit] empty:hidden">
        {!isComputer && choice}
        {tab === 'crops' && parts.length > 1 && (
          <SegmentedControl
            label="Which crops"
            value={current.id}
            options={parts.map(({ id, label }) => ({
              value: id,
              label: id === tab ? 'All crops' : label,
            }))}
            onChange={go}
          />
        )}
      </div>
      {shown}
    </Screen>
  );
}
