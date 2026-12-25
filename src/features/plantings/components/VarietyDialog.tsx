import { useState } from 'react';
import { saved } from '@/app/shell';
import { methodOf, titleOf } from '@/domain/schedule';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { type Grown, nameOf, type Series } from '../model/grown';
import type { VarietyChoice } from '../model/known';
import { setVariety } from '../writes';
import { VarietyPicker } from './VarietyPicker';

/** Says which variety it is, for one sowing or for all of them. */
export function VarietyDialog({
  grown,
  series,
  onClose,
}: {
  grown: Grown;
  series: Series | null;
  onClose: () => void;
}) {
  const { row, crop, variety, ctx, status } = grown;
  const [choice, setChoice] = useState<VarietyChoice>({
    id: row.varietyId,
    name: variety?.name ?? row.varietyName,
  });
  const [isAll, setAll] = useState(true);
  const save = async () => {
    const title = `Now ${titleOf(crop, choice.name)}`;
    const write =
      series && !isAll
        ? setVariety([grown], choice, title)
        : setVariety(series?.all ?? [grown], choice, title, row.growItemId);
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
          toStart={
            status === 'planned' ? { ...ctx, method: methodOf(crop, row.methodId) } : undefined
          }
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
