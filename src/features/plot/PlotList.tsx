import type { LucideIcon } from 'lucide-react';
import { Fence, Layers2, Shovel, TreeDeciduous, Warehouse } from 'lucide-react';
import type { ReactNode } from 'react';
import { Screen, useSheet } from '@/app/shell';
import { type Layout, useSetting } from '@/db';
import type { AdvisedBedWater } from '@/domain/water';
import type { MapTarget } from '@/map/types';
import { usePlotWater } from '@/services/water';
import { Card, List, ListRow } from '@/ui/Card';
import { Tag } from '@/ui/Chip';
import { formatLength, formatSize } from '@/ui/format';
import { Stamp } from '@/ui/Stamp';
import { DropletGauge, StateBadge } from '@/ui/Water';

interface Row {
  target: MapTarget;
  name: string;
  detail: string;
  needsConfirm?: boolean;
  /** Once there is weather to work it out from. */
  water?: AdvisedBedWater | undefined;
}

/** Everything on the plot as lists: the map without the drawing. */
export function PlotList({ layout, aside }: { layout: Layout; aside?: ReactNode }) {
  const unit = useSetting('lengthUnit') ?? 'm';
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
      {groups.map((group) => group.rows.length > 0 && <Group key={group.title} {...group} />)}
    </Screen>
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
                {water && canWait(water) ? `${detail}, can wait for rain` : detail}
                {needsConfirm && <Tag tone="amber">Check me</Tag>}
              </span>
            }
            aside={water && <Wetness water={water} />}
            onSelect={() => open(target)}
          />
        ))}
      </List>
    </Card>
  );
}

/** Dry, but rain is on its way. */
const canWait = ({ advice: { action } }: AdvisedBedWater): boolean =>
  action === 'hold-off' || action === 'maybe-rain';

/** How wet a bed is. It says "water" only of a bed that the map and Today say it of as well. */
function Wetness({ water }: { water: AdvisedBedWater }) {
  const { state } = water;
  if (!canWait(water)) return <StateBadge level={state} inColumn />;
  const drop = <DropletGauge fill={state === 'soon' ? 1 / 3 : 0} className="size-4" />;
  return (
    <Stamp mark={drop} inColumn>
      Dry
    </Stamp>
  );
}
