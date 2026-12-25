import { useState } from 'react';
import { saved } from '@/app/shell';
import { methodOf, titleOf } from '@/domain/schedule';
import { type PacketBox, packetsFor, startsFrom } from '@/domain/seeds';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { type Grown, nameOf, type Series } from '../model/grown';
import type { VarietyChoice } from '../model/known';
import { takenFrom } from '../model/packet';
import { setVariety } from '../writes';
import { VarietyPicker } from './VarietyPicker';

/** Says which variety it is, and from which packet, for one sowing or for all of them. */
export function VarietyDialog({
  grown,
  series,
  box,
  onClose,
}: {
  grown: Grown;
  series: Series | null;
  box: PacketBox;
  onClose: () => void;
}) {
  const { row, crop, variety, ctx, status } = grown;
  const [choice, setChoice] = useState<VarietyChoice>({
    id: row.varietyId,
    name: variety?.name ?? row.varietyName,
    packetId: row.seedPacketId ?? null,
  });
  const [isAll, setAll] = useState(true);
  const isPlan = status === 'planned';
  const method = methodOf(crop, row.methodId);
  // How it is started is settled here, so only what is for that.
  const packets = packetsFor(box, crop, row.seedPacketId).filter((p) => startsFrom(p, method));
  const taken = takenFrom(choice, crop, packets, {
    method,
    mayPick: isPlan && choice.packetId === undefined,
  });
  const save = async () => {
    const title = `Now ${titleOf(crop, taken.variety.name)}`;
    const others = series?.all.filter((other) => other.row.id !== row.id) ?? [];
    const write =
      series && !isAll
        ? setVariety([grown], taken.variety, title)
        : setVariety([grown, ...others], taken.variety, title, row.growItemId);
    if (await saved(title, write)) onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={nameOf(grown)}
      actions={<Button onClick={() => void save()}>Save</Button>}
    >
      <div className="flex flex-col gap-3">
        <VarietyPicker
          crop={crop}
          choice={choice}
          taken={taken}
          packets={packets}
          box={box}
          plants={isPlan ? row.plantCount : undefined}
          toStart={isPlan ? { ...ctx, method } : undefined}
          onChange={setChoice}
        />
        {series && (
          <SegmentedControl
            label="Which sowings"
            showLabel
            value={isAll ? 'all' : 'one'}
            options={[
              { value: 'all', label: `All ${series.all.length}` },
              { value: 'one', label: 'Only this one' },
            ]}
            onChange={(value) => setAll(value === 'all')}
          />
        )}
      </div>
    </Dialog>
  );
}
