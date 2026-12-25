import { CircleHelp } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import type { SheetProps } from '@/app/extensions';
import { useSheet, useToday } from '@/app/shell';
import { hostOf } from '@/domain/sharing';
import type { ISODate } from '@/domain/types';
import { useForecast } from '@/services/forecast';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { plural } from '@/ui/format';
import { Stamp } from '@/ui/Stamp';
import { TickBox } from '@/ui/TickBox';
import { useBedPlantings, usePlantings, useStandingTrees, useUnknownCrops } from '../data';
import { byPhase, type Grown, nameOf, type Series, seriesOf } from '../model/grown';
import { stepDue } from '../model/steps';
import type { StandingTree } from '../model/trees';
import { amongWords, capital, dayWords, peekWords, statusWords, treeWords } from '../model/words';
import { usePlantingLinks } from './use-planting-links';
import { useStep } from './use-step';

export function GrowingPeek({ target }: SheetProps) {
  const all = useBedPlantings(target.id);
  const trees = useStandingTrees(target.id);
  // While an action's choices are open, they need the room.
  const [params] = useSearchParams();
  if (!all || !trees || params.has('do')) return null;
  return <p>{peekWords(byPhase(all), trees)}</p>;
}

/** What is in a bed and what is on its way, each with its next job, and the trees that stand there. */
export function GrowingSection({ target }: SheetProps) {
  const today = useToday();
  const all = usePlantings();
  const trees = useStandingTrees(target.id);
  const unknown = useUnknownCrops(target.id);
  if (!all || !trees) return <Loading />;
  const here = all.filter((g) => g.row.bedId === target.id);
  if (here.length + trees.length + unknown === 0) {
    return <p>Nothing has been planted here yet. Tap Plant to add a crop.</p>;
  }
  const { now, next, past } = byPhase(here);
  // One that was never started needs a decision, so it is not put away with what is over.
  const missed = past.filter((g) => g.expectation.lapsed);
  const over = past.filter((g) => !g.expectation.lapsed);
  const rowsOf = (some: readonly Grown[]) =>
    some.map((grown) => (
      <PlantingRows
        key={grown.row.id}
        grown={grown}
        series={seriesOf(grown, all)}
        host={hostOf(grown, here)}
        today={today}
      />
    ));
  return (
    <div className="flex flex-col gap-4">
      {now.length + trees.length + next.length + missed.length > 0 ? (
        <List label="Growing now and next">
          {rowsOf(now)}
          {trees.map((standing) => (
            <TreeRow key={standing.tree.id} standing={standing} today={today} />
          ))}
          {rowsOf([...next, ...missed])}
        </List>
      ) : (
        <p>Nothing is growing here, and nothing is planned.</p>
      )}
      {unknown > 0 && (
        <p>
          {plural(unknown, 'planting')} here {unknown === 1 ? 'is' : 'are'} of a crop that is not in
          the library.
        </p>
      )}
      {over.length > 0 && <Over all={over} today={today} />}
    </div>
  );
}

/** A planting, and under it the job that is due. */
function PlantingRows({
  grown,
  series,
  host,
  today,
}: {
  grown: Grown;
  series: Series | null;
  /** What it grows among. */
  host: Grown | undefined;
  today: ISODate;
}) {
  const { open } = usePlantingLinks();
  const log = useStep(grown);
  const { row } = grown;
  const forecast = useForecast(row.id);
  const due = stepDue(grown, today);
  return (
    <>
      <ListRow
        title={nameOf(grown)}
        detail={
          <>
            {host && `${capital(amongWords([host]))}. `}
            {series && `Sowing ${series.nth} of ${series.all.length}. `}
            {statusWords(grown, today, forecast)}
            {row.needsConfirm && (
              <span className="mt-1 block">
                <Stamp tone="soon" icon={CircleHelp}>
                  Check this.
                </Stamp>
              </span>
            )}
          </>
        }
        onSelect={() => open(grown)}
      />
      {due && (
        <li className="flex items-center">
          <TickBox
            label={`Done today: ${due.label}, ${nameOf(grown)}`}
            checked={false}
            onChange={() => void log(due.stage, today)}
          />
          <p className="pl-1">
            <span className="font-semibold">{due.label}</span> {whenDue(due.window, today)}
          </p>
        </li>
      )}
    </>
  );
}

function TreeRow({ standing, today }: { standing: StandingTree; today: ISODate }) {
  const { open } = useSheet();
  const { id, name } = standing.tree;
  const forecast = useForecast(id);
  return (
    <ListRow
      title={name}
      detail={treeWords(standing, today, forecast) || undefined}
      onSelect={() => open({ kind: 'tree', id })}
    />
  );
}

const whenDue = ({ from, to }: { from: ISODate; to: ISODate }, today: ISODate): string => {
  if (from > today) return `from ${dayWords(from, today)}`;
  return to < today ? `was due by ${dayWords(to, today)}` : `by ${dayWords(to, today)}`;
};

function Over({ all, today }: { all: readonly Grown[]; today: ISODate }) {
  const { open } = usePlantingLinks();
  const [isShown, setShown] = useState(false);
  return (
    <div>
      <Button variant="quiet" className="-ml-4" onClick={() => setShown(!isShown)}>
        {isShown ? 'Hide what is over' : `Show ${plural(all.length, 'crop')} that came before`}
      </Button>
      {isShown && (
        <List label="What came before">
          {all.map((grown) => (
            <ListRow
              key={grown.row.id}
              title={nameOf(grown)}
              detail={statusWords(grown, today)}
              onSelect={() => open(grown)}
            />
          ))}
        </List>
      )}
    </div>
  );
}
