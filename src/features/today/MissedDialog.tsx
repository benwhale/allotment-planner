import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useSaving } from '@/app/shell';
import { formatRange } from '@/domain/reasons';
import { cropNoun, withHarvests } from '@/domain/schedule';
import { doneAnswers, type WhenAnswer } from '@/domain/tasks';
import type { Task } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { WhenChoice } from '@/ui/WhenChoice';
import { useDay } from './day';
import { seeSpace } from './said';
import { save } from './save';
import { finish, leaveOut } from './writes';

/** A crop whose time went by without a word: it went in, roughly then, or it did not. */
export function MissedDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const { today, records, names } = useDay();
  const navigate = useNavigate();
  const [when, setWhen] = useState<WhenAnswer>();
  const [isSaving, saveOnce] = useSaving();
  const crop = names.crop(task);
  const row = records.plantings.find(({ id }) => id === task.plantingId);
  if (!crop || !row) return null;
  const noun = cropNoun(crop);
  const onYes = async () => {
    if (!when) return;
    const { date, isRough } = when;
    await save(`Noted: the ${noun} went in`, (label) =>
      finish(label, [task], { date, isRough }, records),
    );
    onClose();
  };
  const onNo = async () => {
    await save(`Left out: ${noun}`, (label) => leaveOut(label, [task], today, records), {
      otherAction: seeSpace(row.id, navigate),
    });
    onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={task.title}
      actions={
        <>
          <Button disabled={isSaving || !when} onClick={() => saveOnce(onYes)}>
            Yes, it’s in
          </Button>
          <Button variant="secondary" disabled={isSaving} onClick={() => saveOnce(onNo)}>
            No, not this year
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p>It was due {formatRange(task.window)}, and nothing has been noted since.</p>
        <WhenChoice
          label="If you did, roughly when?"
          options={doneAnswers(task, today, withHarvests(row, records.harvests))}
          value={when}
          today={today}
          onChange={setWhen}
        />
      </div>
    </Dialog>
  );
}
