import { useNavigate } from 'react-router';
import { useSaving } from '@/app/shell';
import { causesFor, withHarvests } from '@/domain/schedule';
import { doneAnswers, failedAnswers } from '@/domain/tasks';
import type { Task } from '@/domain/types';
import { fail } from '@/services/ending';
import { FailedDialog } from '@/ui/FailedDialog';
import { useDay } from './day';
import { nothingWords, seeSpace } from './said';
import { save } from './save';

/** A crop that came to nothing: why, and roughly when. */
export function NothingDialog({
  task,
  isLongAgo = false,
  onClose,
}: {
  task: Task;
  /** Its season is over, so it did not fail in the last weeks. */
  isLongAgo?: boolean;
  onClose: () => void;
}) {
  const { today, records, names } = useDay();
  const navigate = useNavigate();
  const [isSaving, saveOnce] = useSaving();
  const crop = names.crop(task);
  const row = records.plantings.find(({ id }) => id === task.plantingId);
  if (!crop || !row) return null;
  const planting = withHarvests(row, records.harvests);
  const recent = failedAnswers(today, planting);
  const causes = causesFor(crop, row, isLongAgo ? task.window.from : today);
  return (
    <FailedDialog
      title={nothingWords(crop)}
      causes={causes}
      whens={isLongAgo ? doneAnswers(task, today, planting) : recent}
      first={isLongAgo ? undefined : recent[0]}
      today={today}
      isSaving={isSaving}
      onClose={onClose}
      onSave={({ when: { date, isRough }, causeId, note }) =>
        saveOnce(async () => {
          const why = causes.find(({ id }) => id === causeId)?.why;
          const known = why && { ...why, ...(note && { note }) };
          await save(
            `Noted: ${nothingWords(crop).toLowerCase()}`,
            (label) => fail(label, { id: row.id, crop }, { date, isRough }, known),
            { otherAction: seeSpace(row.id, navigate) },
          );
          onClose();
        })
      }
    />
  );
}
