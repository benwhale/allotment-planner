import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ModeSheet, useToday } from '@/app/shell';
import { useSetting } from '@/db';
import { type MapLayout, useMapStore } from '@/map';
import { Card, List, ListRow } from '@/ui/Card';
import { add } from '../adding';
import { type Kind, kindsFor } from '../model/kinds';
import { sizeWords } from '../words';
import { KindPicture } from './KindPicture';

/** Everything that can be put on the plot, each with its picture and its usual size. */
export function AddSheet({
  open,
  onClose,
  layout,
}: {
  open: boolean;
  onClose: () => void;
  layout: MapLayout;
}) {
  const [size, setSize] = useState<'peek' | 'half' | 'full'>('half');
  const today = useToday();
  const unit = useSetting('lengthUnit') ?? 'm';
  const turn = useMapStore((s) => s.turn);
  const groups = useMemo(() => kindsFor(layout, today), [layout, today]);
  const choose = (kind: Kind) => {
    onClose();
    void add(kind);
  };
  return (
    <ModeSheet
      open={open}
      onClose={onClose}
      title="Add to the plot"
      size={size}
      onSizeChange={setSize}
      peek={
        <p className="text-small text-ink-muted">
          It lands where the map is looking. You can move and resize it then.
        </p>
      }
    >
      <div className="flex flex-col gap-5">
        {groups.map(({ title, kinds }) => (
          <Card key={title} title={title}>
            <List label={title}>
              {kinds.map((kind) => (
                <ListRow
                  key={kind.label}
                  title={kind.label}
                  detail={sizeWords(kind.shape, turn, unit)}
                  picture={<KindPicture kind={kind} plot={layout.plot} />}
                  aside={<Plus aria-hidden className="size-6 shrink-0" />}
                  onSelect={() => choose(kind)}
                />
              ))}
            </List>
          </Card>
        ))}
      </div>
    </ModeSheet>
  );
}
