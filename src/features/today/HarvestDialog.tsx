import { useState } from 'react';
import { useNavigate } from 'react-router';
import { describeReasons } from '@/domain/reasons';
import { cropNoun, isLifted, isPerennial } from '@/domain/schedule';
import { countedAs, lookAgainOn, usualAmount } from '@/domain/tasks';
import type { Crop, Task } from '@/domain/types';
import { logHarvest } from '@/services/harvest';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { SwitchRow, TextField } from '@/ui/Fields';
import { HarvestAmount, isNoAmount } from '@/ui/HarvestAmount';
import { More } from '@/ui/More';
import { useDay } from './day';
import { laterWords } from './said';
import { save } from './save';
import { useSaving } from './use-saving';
import { putOff } from './writes';

/** Asks how much was picked. An amount is chosen already, so "Log harvest" can be the next tap. */
export function HarvestDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const { names } = useDay();
  const crop = names.crop(task);
  return crop ? <Form task={task} crop={crop} onClose={onClose} /> : null;
}

function Form({ task, crop, onClose }: { task: Task; crop: Crop; onClose: () => void }) {
  const { today, records, reasonNames } = useDay();
  const navigate = useNavigate();
  const { plantingId, treeId, bedId } = task;
  const [quantity, setQuantity] = useState(() =>
    usualAmount(
      crop,
      records.harvests.filter((h) =>
        plantingId ? h.plantingId === plantingId : h.treeId === treeId,
      ),
    ),
  );
  const asksForLast = task.action && 'stage' in task.action && task.action.stage === 'lastHarvest';
  const [isLast, setIsLast] = useState(asksForLast ?? false);
  const [pickedOn, setPickedOn] = useState(today);
  const [isSaving, saveOnce] = useSaving();
  const isFuture = pickedOn > today;
  const noun = cropNoun(crop);

  const onSave = async () => {
    const from = plantingId ? { plantingId, bedId } : { treeId: treeId ?? '' };
    await save(`Harvest logged: ${noun}`, async () => {
      const { historyId } = await logHarvest({ from, crop, date: pickedOn, quantity, isLast });
      return historyId;
    });
    onClose();
  };
  const onNotReady = async () => {
    const until = lookAgainOn(task, today);
    await save(laterWords(task.title, until, today), (label) =>
      putOff(label, [task], until, records),
    );
    onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={task.title}
      actions={
        <>
          <Button
            disabled={isSaving || isFuture || isNoAmount(quantity)}
            onClick={() => saveOnce(onSave)}
          >
            Log harvest
          </Button>
          <Button variant="secondary" disabled={isSaving} onClick={() => saveOnce(onNotReady)}>
            Not ready yet
          </Button>
          {plantingId && (
            <Button
              variant="quiet"
              className="-ml-4 self-start"
              onClick={() => navigate(`/planting/${encodeURIComponent(plantingId)}`)}
            >
              See the {noun}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p>{describeReasons(task.reasons, reasonNames)}</p>
        <HarvestAmount value={quantity} counted={countedAs(crop)} onChange={setQuantity} />
        <SwitchRow
          label="That was the last of it"
          detail={lastWords(crop, treeId !== undefined)}
          checked={isLast}
          onChange={setIsLast}
        />
        <More label="It was on another day">
          <TextField
            type="date"
            label="Picked on"
            max={today}
            error={isFuture ? 'That day is still to come.' : undefined}
            value={pickedOn}
            onChange={(e) => e.target.value && setPickedOn(e.target.value)}
          />
        </More>
      </div>
    </Dialog>
  );
}

const lastWords = (crop: Crop, isTree: boolean): string => {
  if (isTree || isPerennial(crop)) return 'There is no more until next year.';
  return isLifted(crop) ? 'The ground then counts as free.' : 'Clearing the bed comes next.';
};
