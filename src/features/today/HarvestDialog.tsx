import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useSaving } from '@/app/shell';
import { describeReasons } from '@/domain/reasons';
import { cropNoun, isPerennial } from '@/domain/schedule';
import { countedAs, lastPickWords, lookAgainOn, usualAmount } from '@/domain/tasks';
import type { Crop, Task } from '@/domain/types';
import { logHarvest } from '@/services/harvest';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { isNoAmount } from '@/ui/HarvestAmount';
import { HarvestFields, type Picked } from '@/ui/HarvestFields';
import { useDay } from './day';
import { laterWords, nothingWords } from './said';
import { save } from './save';
import { giveUp, putOff } from './writes';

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
  const asksForLast = task.action && 'stage' in task.action && task.action.stage === 'lastHarvest';
  const [picked, setPicked] = useState<Picked>(() => ({
    quantity: usualAmount(
      crop,
      records.harvests.filter((h) =>
        plantingId ? h.plantingId === plantingId : h.treeId === treeId,
      ),
    ),
    isLast: asksForLast ?? false,
    on: today,
  }));
  const { quantity, isLast, on: pickedOn } = picked;
  const [isSaving, saveOnce] = useSaving();
  const isFuture = pickedOn > today;
  // Once some of it was picked, whatever became of the rest, it has not failed.
  const isUntouched =
    !isPerennial(crop) &&
    !records.harvests.some((h) => h.plantingId === plantingId) &&
    records.plantings.some(({ id, actual }) => id === plantingId && !actual.firstHarvest);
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
  const onNothing = async () => {
    await save(nothingWords(crop), (label) => giveUp(label, task, pickedOn, records));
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
            <div className="-mx-4 flex flex-wrap justify-between gap-x-3">
              <Button
                variant="quiet"
                onClick={() => navigate(`/planting/${encodeURIComponent(plantingId)}`)}
              >
                See the {noun}
              </Button>
              {isUntouched && (
                <Button
                  variant="quiet"
                  disabled={isSaving || isFuture}
                  onClick={() => saveOnce(onNothing)}
                >
                  It came to nothing
                </Button>
              )}
            </div>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p>{describeReasons(task.reasons, reasonNames)}</p>
        <HarvestFields
          value={picked}
          today={today}
          counted={countedAs(crop)}
          lastWords={lastPickWords(crop, treeId !== undefined)}
          onChange={setPicked}
        />
      </div>
    </Dialog>
  );
}
