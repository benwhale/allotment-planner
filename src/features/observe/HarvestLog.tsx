import { useState } from 'react';
import { saved, useSaving, useToday } from '@/app/shell';
import { cropOf } from '@/domain/forecast';
import { cropNoun } from '@/domain/schedule';
import { countedAs, lastPickWords, usualAmount } from '@/domain/tasks';
import type { Harvest } from '@/domain/types';
import { logHarvest } from '@/services/harvest';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { isNoAmount } from '@/ui/HarvestAmount';
import { HarvestFields, type Picked } from '@/ui/HarvestFields';
import type { Watched } from './data';

/** Comes after 'Ready', for whoever picks some straight away. */
export function HarvestLog({ one, onClose }: { one: Watched; onClose: () => void }) {
  const today = useToday();
  const crop = cropOf(one);
  const [picked, setPicked] = useState<Picked>(() => ({
    quantity: usualAmount(crop, one.signs.harvests as readonly Harvest[]),
    isLast: false,
    on: today,
  }));
  const [isSaving, saveOnce, letAgain] = useSaving();
  const isTree = 'tree' in one;
  const { quantity, isLast, on } = picked;
  const onSave = async () => {
    const from = isTree
      ? { treeId: one.tree.id }
      : { plantingId: one.planting.id, bedId: one.planting.bedId ?? undefined };
    const log = async () =>
      (await logHarvest({ from, crop, date: on, quantity, isLast })).historyId;
    if (await saved(`Harvest logged: ${cropNoun(crop)}`, log())) onClose();
    else letAgain();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title="Picked some already?"
      closeLabel="Not yet"
      actions={
        <Button
          disabled={isSaving || on > today || isNoAmount(quantity)}
          onClick={() => saveOnce(onSave)}
        >
          Log harvest
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <HarvestFields
          value={picked}
          today={today}
          counted={countedAs(crop)}
          lastWords={lastPickWords(crop, isTree)}
          onChange={setPicked}
        />
      </div>
    </Dialog>
  );
}
