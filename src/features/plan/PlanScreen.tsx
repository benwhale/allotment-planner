import { CalendarRange } from 'lucide-react';
import { useNavigate, useParams } from 'react-router';
import { ErrorBoundary, Screen, useExtensions } from '@/app/shell';
import { EmptyState } from '@/ui/EmptyState';
import { SegmentedControl } from '@/ui/SegmentedControl';

/** The frame of Plan. Package U5 adds the timeline, calendar and rotation through `planViews`. */
export function PlanScreen() {
  const views = useExtensions('planViews');
  const { view } = useParams();
  const navigate = useNavigate();
  const current = views.find((v) => v.id === view) ?? views[0];
  return (
    <Screen title="Plan">
      {current ? (
        <>
          {views.length > 1 && (
            <SegmentedControl
              label="View"
              value={current.id}
              options={views.map((v) => ({ value: v.id, label: v.label }))}
              onChange={(id) => navigate(`/plan/${id}`, { replace: true })}
            />
          )}
          <ErrorBoundary key={current.id} inline>
            <current.Component />
          </ErrorBoundary>
        </>
      ) : (
        <EmptyState icon={CalendarRange} title="Nothing planned yet">
          Your crop timeline, sowing calendar and rotation will show here.
        </EmptyState>
      )}
    </Screen>
  );
}
