import type { SheetProps } from '@/app/extensions';
import { useToday } from '@/app/shell';
import { cropOf, forecastInShort, growthSteps } from '@/domain/forecast';
import { expectationOf, isInBed } from '@/domain/schedule';
import type { PlanAdjustment } from '@/domain/types';
import { usePlanAdjustments } from '@/services/forecast';
import { Card } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { AdjustmentCard } from './AdjustmentCard';
import { DiaryTable } from './DiaryTable';
import { useWatched } from './data';
import { ForecastPart } from './ForecastPart';
import { ObserveForm } from './ObserveForm';

/** On the page of a planting: when it will be ready, and what can be noted of it. */
export function WatchPlanting({ plantingId }: { plantingId: string }) {
  const one = useWatched(plantingId);
  const all = usePlanAdjustments();
  if (!one || 'tree' in one) return null;
  const { planting, ctx } = one;
  const isBegun = isInBed(expectationOf(planting, ctx)) || planting.actual.sowIndoors;
  const mine = (all ?? []).filter((a) => !a.alternativeTo && isAbout(a, plantingId));
  return (
    <>
      {mine.map((adjustment) => (
        <AdjustmentCard key={adjustment.key} adjustment={adjustment} />
      ))}
      {/* A plan that nobody has begun has its dates in its steps. */}
      {one.forecast && isBegun && (
        <>
          <Card title="Harvest forecast">
            <ForecastPart one={one} />
          </Card>
          <Card title="What do you see?">
            <ObserveForm one={one} />
          </Card>
          <DiaryTable one={one} />
        </>
      )}
    </>
  );
}

const isAbout = ({ about, changes, moves = [], drops = [] }: PlanAdjustment, id: string) =>
  about === id || drops.includes(id) || [...changes, ...moves].some((c) => c.plantingId === id);

/** Said of a tree that nobody can tell anything about. */
export const NO_KIND = 'Choose what kind of tree it is, and this says when it should crop.';

/** In the sheet of a tree. What can be noted is behind its own button. */
export function WatchTree({ target }: SheetProps) {
  const one = useWatched(target.id);
  if (one === undefined) return <Loading />;
  if (!one) return <p>{NO_KIND}</p>;
  return (
    <div className="flex flex-col gap-5">
      <ForecastPart one={one} />
      <DiaryTable one={one} />
    </div>
  );
}

export function TreePeek({ target }: SheetProps) {
  const today = useToday();
  const one = useWatched(target.id);
  if (!one?.forecast) return null;
  const last = growthSteps(one, today).findLast(({ seenOn }) => seenOn);
  return (
    <p>
      {forecastInShort(one.forecast, cropOf(one), today)}
      {last && ` Seen: ${last.label.toLowerCase()}.`}
    </p>
  );
}
