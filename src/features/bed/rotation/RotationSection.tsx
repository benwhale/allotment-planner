import { TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { SheetProps } from '@/app/extensions';
import { useToday } from '@/app/shell';
import { useRow } from '@/db';
import { yearOf } from '@/domain/dates';
import { describeReasons } from '@/domain/reasons';
import {
  bedHistory,
  checkPlanting,
  cropsOf,
  type HistoryCrop,
  type RotationContext,
  rotationGroups,
  wentInOn,
} from '@/domain/rotation';
import type { Planting } from '@/domain/types';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { Stamp } from '@/ui/Stamp';
import { useReasonNames } from '../names';
import { BeforeDialog } from './BeforeDialog';
import { useRotationContext } from './data';
import { nounList } from './words';
import { groupsToWait, yearRows } from './years';

/** What grew here year by year, what is planned too soon, and what can come back when. */
export function RotationSection({ target }: SheetProps) {
  const today = useToday();
  const season = yearOf(today);
  const bed = useRow('beds', target.id);
  const ctx = useRotationContext(target.id);
  const [isAdding, setAdding] = useState(false);
  const history = useMemo(
    () => ctx && bedHistory(target.id, ctx, season + 1),
    [target.id, ctx, season],
  );
  if (!bed || !ctx || !history) return <Loading />;

  const rows = yearRows(history, season);
  const waiting = groupsToWait(history, season);
  return (
    <div className="flex flex-col gap-4">
      {rows.length === 0 && (
        <p>
          Add what grew here in the last few years, and the app can say what is too soon to come
          back.
        </p>
      )}
      <TooSoon ctx={ctx} />
      {waiting.length > 0 && (
        <p>
          Leave out next year:{' '}
          {waiting.map(({ group, backIn }) => `${cropsOf(group)} until ${backIn}`).join(', ')}.
        </p>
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
function TooSoon({ ctx }: { ctx: RotationContext }) {
  const names = useReasonNames();
  const found = ctx.plantings.filter(canStillMove).flatMap((planting) => {
    const check = checkPlanting(planting, ctx);
    return check && check.level !== 'ok' ? { planting, ...check } : [];
  });
  if (found.length === 0) return null;
  return (
    <ul aria-label="Too soon" className="flex flex-col gap-3">
      {found.map(({ planting, level, reasons, season }) => (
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

/** It has a day to go in, and has not gone in. */
const canStillMove = (planting: Planting): boolean => {
  const { plan, actual } = planting;
  return Boolean(plan.plantOut ?? plan.sowDirect) && !wentInOn(planting) && !actual.clear;
};

const cropList = (crops: readonly HistoryCrop[], ctx: RotationContext): string =>
  nounList(crops.map(({ cropId }) => (cropId && ctx.crops(cropId)) || { name: 'Green manure' }));
