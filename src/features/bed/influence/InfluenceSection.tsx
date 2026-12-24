import { useMemo } from 'react';
import type { SheetProps } from '@/app/extensions';
import { useSheet } from '@/app/shell';
import { type Layout, useLayout, useSetting } from '@/db';
import { bedsDrawnOnBy, rootZones } from '@/domain/influences';
import type { Bed } from '@/domain/types';
import { RootsKey } from '@/map';
import { List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { HedgeFields, TreeFields } from './SizeFields';
import { drinksFrom, reachWords } from './words';

/** How big a tree or a hedge is, and what that takes from the beds around it. */
export function InfluenceSection({ target }: SheetProps) {
  const layout = useLayout();
  const unit = useSetting('lengthUnit') ?? 'm';
  const { open } = useSheet();
  const drawnOn = useMemo(() => layout && drawnOnBy(target.id, layout), [target.id, layout]);
  if (!layout || !drawnOn) return <Loading />;
  const tree = layout.trees.find((t) => t.id === target.id);
  const hedge = layout.areas.find((a) => a.id === target.id);
  const zone = rootZones(layout).find((z) => z.id === target.id);
  return (
    <div className="flex flex-col gap-5">
      {zone && (
        <p>
          {reachWords(zone, unit)}
          {drawnOn.length > 0 &&
            ' In summer they take this share of the water that each bed loses:'}
        </p>
      )}
      {drawnOn.length > 0 && (
        <div>
          <List label="Beds it drinks from">
            {drawnOn.map(({ bed, sharePct }) => (
              <ListRow
                key={bed.id}
                title={bed.name}
                aside={
                  <span className="text-small font-semibold">about {Math.round(sharePct)}%</span>
                }
                onSelect={() => open({ kind: 'bed', id: bed.id })}
              />
            ))}
          </List>
          <p className="text-small">What each bed needs already counts this.</p>
        </div>
      )}
      {tree && <TreeFields tree={tree} />}
      {hedge && <HedgeFields hedge={hedge} />}
    </div>
  );
}

/** The beds a tree or hedge drinks from, beside the line that shows its roots on the map. */
export function InfluencePeek({ target }: SheetProps) {
  const layout = useLayout();
  const drawnOn = useMemo(() => layout && drawnOnBy(target.id, layout), [target.id, layout]);
  if (!drawnOn) return null;
  return (
    <p className="flex items-center gap-2 text-small">
      <RootsKey />
      <span className="min-w-0 flex-1">{drinksFrom(drawnOn.map(({ bed }) => bed.name))}</span>
    </p>
  );
}

interface DrawnOn {
  bed: Bed;
  sharePct: number;
}

function drawnOnBy(sourceId: string, layout: Layout): DrawnOn[] {
  return bedsDrawnOnBy(sourceId, layout.beds, layout).flatMap(({ bedId, sharePct }) => {
    const bed = layout.beds.find((b) => b.id === bedId);
    return bed ? { bed, sharePct } : [];
  });
}
