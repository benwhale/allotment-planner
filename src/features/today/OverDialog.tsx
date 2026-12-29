import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useSaving } from '@/app/shell';
import { addDays, yearOf } from '@/domain/dates';
import { formatDay } from '@/domain/reasons';
import { cropNoun, frostUnderCover, withHarvests } from '@/domain/schedule';
import { likelyDay } from '@/domain/tasks';
import type { Task } from '@/domain/types';
import { useFrostDates } from '@/services/weather';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { useDay } from './day';
import { NothingDialog } from './NothingDialog';
import { laterWords } from './said';
import { save } from './save';
import { canComeToNothing, finish, keepUntil, putOff } from './writes';

/** It is asked about again after so many days while some of it is still there. */
const LOOK_AGAIN_DAYS = 14;

/** What became of a crop that nobody has said anything about by the end of its season. */
export function OverDialog({
  task,
  isReplaced = false,
  onClose,
}: {
  task: Task;
  /** Another crop has just gone in where it stood, so it went lately, and not at the end of its season. */
  isReplaced?: boolean;
  onClose: () => void;
}) {
  const { today, records, names } = useDay();
  const navigate = useNavigate();
  const [isSaving, saveOnce] = useSaving();
  const [isFailing, setFailing] = useState(false);
  const frost = useFrostDates(yearOf(today));
  const crop = names.crop(task);
  const planting = records.plantings.find(({ id }) => id === task.plantingId);
  if (!crop || !planting) return null;
  const noun = cropNoun(crop);
  const day = isReplaced
    ? task.window.to
    : likelyDay(task, today, withHarvests(planting, records.harvests));
  if (isFailing)
    return (
      <NothingDialog
        task={task}
        isLongAgo={!isReplaced}
        on={isReplaced ? day : today}
        onClose={onClose}
      />
    );
  const cover = records.beds.find(({ id }) => id === planting.bedId)?.cover ?? 'open';
  const ctx = {
    crop,
    variety: records.library.variety(crop.id, planting.varietyId),
    frost: frostUnderCover(frost, cover),
    today,
  };
  const until = addDays(today, LOOK_AGAIN_DAYS);
  const say = (said: string, write: (label: string) => Promise<number | null>) =>
    saveOnce(async () => {
      await save(said, write);
      onClose();
    });
  return (
    <Dialog
      open
      onClose={onClose}
      title={task.title}
      actions={
        <>
          <Button
            disabled={isSaving}
            onClick={() =>
              say(`Noted: ${noun} used up`, (l) =>
                finish(l, [task], { date: day, isRough: true }, records),
              )
            }
          >
            Picked and used
          </Button>
          {canComeToNothing(crop, planting.id, records) && (
            <Button variant="secondary" disabled={isSaving} onClick={() => setFailing(true)}>
              It came to nothing
            </Button>
          )}
          <Button
            variant="secondary"
            disabled={isSaving}
            onClick={() =>
              isReplaced
                ? say(`Noted: ${noun} still there`, (l) => putOff(l, [task], until, records))
                : say(laterWords(`ask about the ${noun}`, until, today), (l) =>
                    keepUntil(l, task, until, ctx),
                  )
            }
          >
            Some is still there
          </Button>
          <Button
            variant="quiet"
            className="-ml-4 self-start"
            onClick={() => navigate(`/planting/${encodeURIComponent(task.plantingId ?? '')}`)}
          >
            See the {noun}
          </Button>
        </>
      }
    >
      <p>
        {isReplaced
          ? `Something else has just gone in where the ${noun} stood. If it is gone, say so, and it no longer counts as growing.`
          : `Its season ended about ${formatDay(task.window.to)}, and nothing has been noted. Once it is gone, the ground counts as free.`}{' '}
        It stays in the history of the bed either way.
      </p>
    </Dialog>
  );
}
