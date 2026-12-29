import { useNavigate } from 'react-router';
import { useSaving } from '@/app/shell';
import { formatDay } from '@/domain/reasons';
import { withHarvests } from '@/domain/schedule';
import { doneAnswers, failedAnswers } from '@/domain/tasks';
import type { ISODate, Task } from '@/domain/types';
import { causesFor, fail, whyOf } from '@/services/ending';
import { FailedDialog } from '@/ui/FailedDialog';
import { useDay } from './day';
import { nothingWords, seeSpace } from './said';
import { save } from './save';
import { useDateProblem } from './use-date-problem';

/** A crop that came to nothing: why, and roughly when. */
export function NothingDialog({
  task,
  isLongAgo = false,
  on,
  onClose,
}: {
  task: Task;
  /** Its season is over, so it did not fail in the last weeks. */
  isLongAgo?: boolean;
  /** The day on which it must have gone, when that is known. Today unless told otherwise. */
  on?: ISODate;
  onClose: () => void;
}) {
  const { today, records, names } = useDay();
  const navigate = useNavigate();
  const [isSaving, saveOnce] = useSaving();
  const problemOn = useDateProblem();
  const crop = names.crop(task);
  const row = records.plantings.find(({ id }) => id === task.plantingId);
  if (!crop || !row) return null;
  const planting = withHarvests(row, records.harvests);
  const known =
    on && on !== today ? [{ id: 'then', label: formatDay(on), date: on, isRough: false }] : [];
  const recent = [...known, ...failedAnswers(today, planting)];
  const causes = causesFor(crop, row, isLongAgo ? task.window.from : today);
  return (
    <FailedDialog
      title={nothingWords(crop)}
      causes={causes}
      whens={isLongAgo ? doneAnswers(task, today, planting) : recent}
      first={isLongAgo ? undefined : recent[0]}
      today={today}
      problemOn={(date) => problemOn(task, date, 'clear')}
      isSaving={isSaving}
      onClose={onClose}
      onSave={({ when: { date, isRough }, causeId, note }) =>
        saveOnce(async () => {
          const why = whyOf(causes, causeId, note);
          await save(
            `Noted: ${nothingWords(crop).toLowerCase()}`,
            (label) => fail(label, { id: row.id, crop }, { date, isRough }, why),
            { otherAction: seeSpace(row, navigate) },
          );
          onClose();
        })
      }
    />
  );
}
