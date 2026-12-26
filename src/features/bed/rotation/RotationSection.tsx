import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import type { SheetProps } from '@/app/extensions';
import { useToday } from '@/app/shell';
import { problemById } from '@/data/problems';
import { useRow } from '@/db';
import { yearOf } from '@/domain/dates';
import { describeReasons } from '@/domain/reasons';
import {
  diseaseWords,
  type HistoryCrop,
  nounList,
  type RotationContext,
  recordStart,
  rotationGroups,
  seasonAfter,
  waitingWords,
} from '@/domain/rotation';
import { type BedRotation, useRotation } from '@/services/rotation';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { Stamp } from '@/ui/Stamp';
import { useReasonNames } from '../names';
import { BeforeDialog } from './BeforeDialog';

/** What grew here year by year, what is planned too soon, and what can come back when. */
export function RotationSection({ target }: SheetProps) {
  const today = useToday();
  const season = yearOf(today);
  const bed = useRow('beds', target.id);
  const rotation = useRotation(target.id);
  const [isAdding, setAdding] = useState(false);
  if (!bed || !rotation) return <Loading />;

  const { ctx, rows, waiting, diseases, tooSoon } = rotation;
  const since = recordStart(rows, season);
  return (
    <div className="flex flex-col gap-4">
      {since === undefined && (
        <p>
          Add what grew here in the last few years, and the app can say what is too soon to come
          back.
        </p>
      )}
      {diseases.map((disease) => (
        <Stamp
          key={disease.problemId}
          tone="today"
          icon={TriangleAlert}
          detail={diseaseWords(disease, seasonAfter(today), ctx.crops)}
        >
          {problemById(disease.problemId)?.name ?? 'A disease'}
        </Stamp>
      ))}
      <TooSoon all={tooSoon} />
      {waitingWords(waiting).map((words) => (
        <p key={words}>{words}</p>
      ))}
      {since !== undefined && since > season - 2 && (
        <p>Nothing is written down before {since}, so this only goes by what grew from then on.</p>
      )}
      {rows.length > 0 && (
        <List label="What grew here">
          {rows.map(({ year, groups }) => (
            <ListRow
              key={year}
              title={year > season ? `${year}, planned` : year}
              detail={
                groups.length === 0
                  ? 'Nothing written down'
                  : groups.map(({ group, crops }) => (
                      <span key={group} className="mt-1 block">
                        <Stamp
                          mark={<span className="font-bold">{rotationGroups[group].letter}</span>}
                          detail={cropList(crops, ctx)}
                        >
                          {rotationGroups[group].name}
                        </Stamp>
                      </span>
                    ))
              }
            />
          ))}
        </List>
      )}
      <Button variant="secondary" block onClick={() => setAdding(true)}>
        Add what grew here before
      </Button>
      <BeforeDialog bed={bed} ctx={ctx} open={isAdding} onClose={() => setAdding(false)} />
    </div>
  );
}

/** Crops that are planned here before their family should be back. */
function TooSoon({ all }: { all: BedRotation['tooSoon'] }) {
  const names = useReasonNames();
  if (all.length === 0) return null;
  return (
    <ul aria-label="Its family was here lately" className="flex flex-col gap-3">
      {all.map(({ planting, level, reasons, season }) => (
        <li key={planting.id}>
          <Stamp
            tone={level === 'avoid' ? 'today' : 'soon'}
            icon={TriangleAlert}
            detail={describeReasons(reasons, { ...names, year: season })}
          >
            {names.crop?.(planting.cropId) ?? 'A crop'} in {planting.seasonYear}.
          </Stamp>
        </li>
      ))}
    </ul>
  );
}

const cropList = (crops: readonly HistoryCrop[], ctx: RotationContext): string =>
  nounList(crops.map(({ cropId }) => (cropId && ctx.crops(cropId)) || { name: 'Green manure' }));
