import { CircleHelp } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import type { SheetProps } from '@/app/extensions';
import { useToday } from '@/app/shell';
import type { ISODate } from '@/domain/types';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { plural } from '@/ui/format';
import { Stamp } from '@/ui/Stamp';
import { TickBox } from '@/ui/TickBox';
import { useBedPlantings, usePlantings, useUnknownCrops } from '../data';
import { byPhase, type Grown, nameOf, type Series, seriesOf } from '../model/grown';
import { stepDue } from '../model/steps';
import { dayWords, peekWords, statusWords } from '../model/words';
import { usePlantingLinks } from './use-planting-links';
import { useStep } from './use-step';

export function GrowingPeek({ target }: SheetProps) {
  const all = useBedPlantings(target.id);
  // While an action's choices are open, they need the room.
  const [params] = useSearchParams();
  if (!all || params.has('do')) return null;
  return <p>{peekWords(byPhase(all))}</p>;
}

/** What is in a bed and what is on its way, each with its next job. */
export function GrowingSection({ target }: SheetProps) {
  const today = useToday();
  const all = usePlantings();
  const unknown = useUnknownCrops(target.id);
  if (!all) return <Loading />;
  const here = all.filter((g) => g.row.bedId === target.id);
  if (here.length + unknown === 0) {
    return <p>Nothing has been planted here yet. Tap Plant to add a crop.</p>;
  }
  const { now, next, past } = byPhase(here);
  // One that was never started needs a decision, so it is not put away with what is over.
  const missed = past.filter((g) => g.expectation.lapsed);
  const over = past.filter((g) => !g.expectation.lapsed);
  const current = [...now, ...next, ...missed];
  return (
    <div className="flex flex-col gap-4">
      {current.length > 0 ? (
        <List label="Growing now and next">
          {current.map((grown) => (
            <PlantingRows
              key={grown.row.id}
              grown={grown}
              series={seriesOf(grown, all)}
              today={today}
            />
          ))}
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
  today,
}: {
  grown: Grown;
  series: Series | null;
  today: ISODate;
}) {
  const { open } = usePlantingLinks();
  const log = useStep(grown);
  const { row } = grown;
  const due = stepDue(grown, today);
  return (
    <>
      <ListRow
        title={nameOf(grown)}
        detail={
          <>
            {series && `Sowing ${series.nth} of ${series.all.length}. `}
            {statusWords(grown, today)}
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
