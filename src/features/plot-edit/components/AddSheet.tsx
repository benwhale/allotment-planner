import { Plus } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { ModeSheet, StandingPanel } from '@/app/shell';
import { useSetting } from '@/db';
import { type MapLayout, useMapStore } from '@/map';
import { Card, List, ListRow } from '@/ui/Card';
import { formatSize } from '@/ui/format';
import { add } from '../adding';
import { type Kind, kindsFor } from '../model/kinds';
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
  const choose = (kind: Kind) => {
    // The second tap of two lands on a list that is on its way out.
    if (!open) return;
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
          It goes near the middle of the map. Move it where you want it.
        </p>
      }
    >
      <Kinds layout={layout} onChoose={choose} />
    </ModeSheet>
  );
}

/** The same beside the plot on a computer, for as long as nothing on it is chosen. */
export function AddPanel({ layout }: { layout: MapLayout }) {
  const freeFrom = useRef(0);
  const choose = (kind: Kind) => {
    // The second click of two is not for another one. The panel of the new thing comes over this one.
    const now = performance.now();
    if (now < freeFrom.current) return;
    freeFrom.current = now + DOUBLE_CLICK_MS;
    void add(kind);
  };
  return (
    <StandingPanel
      title="Add to the plot"
      subtitle="It goes near the middle of the map. Move it where you want it."
    >
      <Kinds layout={layout} onChoose={choose} />
    </StandingPanel>
  );
}
/** As long as Windows waits for the second one. */
const DOUBLE_CLICK_MS = 500;

function Kinds({ layout, onChoose }: { layout: MapLayout; onChoose: (kind: Kind) => void }) {
  const unit = useSetting('lengthUnit') ?? 'm';
  const turn = useMapStore((s) => s.turn);
  const groups = useMemo(() => kindsFor(layout), [layout]);
  return (
    <div className="flex flex-col gap-5">
      {groups.map(({ title, kinds }) => (
        <Card key={title} title={title}>
          <List label={title}>
            {kinds.map((kind) => (
              <ListRow
                key={kind.label}
                title={kind.label}
                detail={formatSize(kind.shape, unit, turn)}
                picture={<KindPicture kind={kind} plot={layout.plot} />}
                aside={<Plus aria-hidden className="size-6 shrink-0" />}
                onSelect={() => onChoose(kind)}
              />
            ))}
          </List>
        </Card>
      ))}
    </div>
  );
}
