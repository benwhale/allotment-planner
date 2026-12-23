import type { LucideIcon } from 'lucide-react';
import { Fence, Layers2, Shovel, TreeDeciduous, Warehouse } from 'lucide-react';
import type { ReactNode } from 'react';
import { Screen, useSheet } from '@/app/shell';
import { type Layout, useSetting } from '@/db';
import type { MapTarget } from '@/map/types';
import { Card, List, ListRow } from '@/ui/Card';
import { Tag } from '@/ui/Chip';
import { formatLength, formatSize } from '@/ui/format';

interface Row {
  target: MapTarget;
  name: string;
  detail: string;
  needsConfirm?: boolean;
}

/** Everything on the plot as lists: the map without the drawing. */
export function PlotList({ layout, aside }: { layout: Layout; aside?: ReactNode }) {
  const unit = useSetting('lengthUnit') ?? 'm';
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
      {groups.map((group) => group.rows.length > 0 && <Group key={group.title} {...group} />)}
    </Screen>
  );
}

function Group({ title, icon, rows }: { title: string; icon: LucideIcon; rows: Row[] }) {
  const { open } = useSheet();
  return (
    <Card title={title}>
      <List label={title}>
        {rows.map((row) => (
          <ListRow
            key={row.target.id}
            icon={icon}
            title={row.name}
            detail={
              <span className="flex flex-wrap items-center gap-2">
                {row.detail}
                {row.needsConfirm && <Tag tone="amber">Check me</Tag>}
              </span>
            }
            onSelect={() => open(row.target)}
          />
        ))}
      </List>
    </Card>
  );
}
