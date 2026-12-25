import type { LucideIcon } from 'lucide-react';
import { Fence, Layers2, Shovel, TreeDeciduous, Warehouse } from 'lucide-react';
import type { ReactNode } from 'react';
import type { MapLayer } from '@/app/extensions';
import { Screen, useSheet, useToday } from '@/app/shell';
import { type Layout, useSetting } from '@/db';
import { type AdvisedBedWater, canWaitForRain } from '@/domain/water';
import { useMapStore } from '@/map';
import type { MapTarget } from '@/map/types';
import { usePlotWater } from '@/services/water';
import { Card, List, ListRow } from '@/ui/Card';
import { Tag } from '@/ui/Chip';
import { Loading } from '@/ui/EmptyState';
import { formatLength, formatSize } from '@/ui/format';
import { StateBadge } from '@/ui/Water';
import { choicesIn, LayerChoice } from './LayerChoice';

interface Row {
  target: MapTarget;
  name: string;
  detail: string;
  needsConfirm?: boolean;
  /** Once there is weather to work it out from. */
  water?: AdvisedBedWater | undefined;
}

/** Everything on the plot as lists: the map without the drawing, and its layers in words. */
export function PlotList({
  layout,
  layers = [],
  aside,
}: {
  layout: Layout;
  layers?: readonly MapLayer[];
  aside?: ReactNode;
}) {
  const unit = useSetting('lengthUnit') ?? 'm';
  const layerId = useMapStore((s) => s.layerId);
  const worded = choicesIn(layers).filter(({ useLines }) => useLines);
  const chosen = worded.find(({ id }) => id === layerId);
  const { beds: waters } = usePlotWater();
  const { plot, beds, trees, structures, areas } = layout;
  const groups: { title: string; icon: LucideIcon; rows: Row[] }[] = [
    {
      title: 'Beds',
      icon: Shovel,
      rows: beds.map((b) => ({
        target: { kind: 'bed', id: b.id },
        name: b.name,
        detail: formatSize(b.shape, unit),
        needsConfirm: b.needsConfirm,
        water: waters.get(b.id),
      })),
    },
    {
      title: 'Trees',
      icon: TreeDeciduous,
      rows: trees.map((t) => ({
        target: { kind: 'tree', id: t.id },
        name: t.name,
        detail: `${formatLength(t.canopyRadiusCm * 2, unit)} wide`,
        needsConfirm: t.needsConfirm,
      })),
    },
    {
      title: 'Structures',
      icon: Warehouse,
      rows: structures.map((s) => ({
        target: { kind: 'structure', id: s.id },
        name: s.name,
        detail: formatSize(s.shape, unit),
        needsConfirm: s.needsConfirm,
      })),
    },
    {
      title: 'Hedges and paths',
      icon: areas.some((a) => a.kind === 'fence') ? Fence : Layers2,
      rows: areas.map((a) => ({
        target: { kind: 'area', id: a.id },
        name: a.name ?? a.kind,
        detail: formatSize(a.shape, unit),
        needsConfirm: a.needsConfirm,
      })),
    },
  ];

  return (
    <Screen
      title={plot.name}
      subtitle={`${formatLength(plot.widthCm, unit)} by ${formatLength(plot.heightCm, unit)}`}
      aside={aside}
    >
      {worded.length > 0 && <LayerChoice label="Show" layers={worded} />}
      {chosen?.useLines ? (
        <LayerLines
          key={chosen.id}
          title={chosen.label}
          useLines={chosen.useLines}
          layout={layout}
        />
      ) : (
        groups.map((group) => group.rows.length > 0 && <Group key={group.title} {...group} />)
      )}
    </Screen>
  );
}

/** What a layer tells about each bed. */
function LayerLines({
  title,
  useLines,
  layout,
}: {
  title: string;
  useLines: NonNullable<MapLayer['useLines']>;
  layout: Layout;
}) {
  const today = useToday();
  const lines = useLines(layout, today);
  const { open } = useSheet();
  if (!lines) return <Loading />;
  const names = new Map(layout.beds.map((bed) => [bed.id, bed.name]));
  return (
    <Card title={title}>
      <List label={title}>
        {lines.map(({ bedId, words, aside }) => (
          <ListRow
            key={bedId}
            icon={Shovel}
            title={names.get(bedId)}
            detail={words}
            aside={aside}
            onSelect={() => open({ kind: 'bed', id: bedId })}
          />
        ))}
      </List>
    </Card>
  );
}

function Group({ title, icon, rows }: { title: string; icon: LucideIcon; rows: Row[] }) {
  const { open } = useSheet();
  return (
    <Card title={title}>
      <List label={title}>
        {rows.map(({ target, name, detail, needsConfirm, water }) => (
          <ListRow
            key={target.id}
            icon={icon}
            title={name}
            detail={
              <span className="flex flex-wrap items-center gap-2">
                {water && canWaitForRain(water) ? `${detail}, can wait for rain` : detail}
                {needsConfirm && <Tag tone="amber">Check me</Tag>}
              </span>
            }
            // It says "water" only of a bed that the map and Today say it of as well.
            aside={
              water && <StateBadge level={water.state} canWait={canWaitForRain(water)} inColumn />
            }
            onSelect={() => open(target)}
          />
        ))}
      </List>
    </Card>
  );
}
