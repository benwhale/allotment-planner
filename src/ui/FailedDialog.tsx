import { useState } from 'react';
import type { ISODate } from '@/domain/types';
import { Button } from './Button';
import { ChipChoice } from './ChipChoice';
import { Dialog } from './Dialog';
import { TextField } from './Fields';
import { WhenChoice, type WhenOption } from './WhenChoice';

export interface FailedAnswer {
  when: WhenOption;
  causeId: string;
  note: string | undefined;
}

/** Why a crop came to nothing, asked while it is still known, and roughly when. */
export function FailedDialog({
  title,
  causes,
  whens,
  first,
  today,
  problemOn,
  isSaving,
  onSave,
  onClose,
}: {
  title: string;
  causes: readonly { id: string; label: string }[];
  whens: readonly WhenOption[];
  /** The answer that is given already, such as today. */
  first?: WhenOption | undefined;
  today: ISODate;
  /** What is wrong with a day, or nothing. */
  problemOn?: (date: ISODate) => string | undefined;
  isSaving?: boolean;
  onSave: (answer: FailedAnswer) => void;
  onClose: () => void;
}) {
  const [causeId, setCauseId] = useState<string>();
  const [when, setWhen] = useState(first);
  const [note, setNote] = useState('');
  const problem = when && problemOn?.(when.date);
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      actions={
        <Button
          disabled={isSaving || !causeId || !when || Boolean(problem)}
          onClick={() =>
            causeId && when && onSave({ when, causeId, note: note.trim() || undefined })
          }
        >
          Save
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <ChipChoice
          label="What went wrong?"
          options={causes}
          value={causeId}
          onChange={setCauseId}
        />
        {causeId === 'other' && (
          <TextField label="What was it?" value={note} onChange={(e) => setNote(e.target.value)} />
        )}
        <WhenChoice
          label="When? About right is fine."
          options={whens}
          value={when}
          today={today}
          error={problem}
          onChange={setWhen}
        />
      </div>
    </Dialog>
  );
}
