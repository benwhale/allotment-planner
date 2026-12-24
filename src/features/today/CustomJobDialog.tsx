import { useState } from 'react';
import type { CustomTask } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { SelectField, TextField } from '@/ui/Fields';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { useDay } from './day';
import { comesUpWords } from './said';
import { save } from './save';
import { useSaving } from './use-saving';
import { saveCustomJob } from './writes';

type Repeat = NonNullable<CustomTask['repeat']>;

const REPEATS: readonly { value: Repeat | 'once'; label: string }[] = [
  { value: 'once', label: 'Once' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

/** Writes down a job of the user's own: "Pay the rent", "Mend the gate". */
export function CustomJobDialog({ row, onClose }: { row?: CustomTask; onClose: () => void }) {
  const { records, today } = useDay();
  const [title, setTitle] = useState(row?.title ?? '');
  const [due, setDue] = useState(row?.due ?? '');
  const [repeat, setRepeat] = useState<Repeat | 'once'>(row?.repeat ?? 'once');
  const [bedId, setBedId] = useState(row?.bedId ?? '');
  const [isSaving, saveOnce] = useSaving();
  const said = title.trim();
  const canSave = said !== '' && !isSaving;

  const onSave = async () => {
    const fields = {
      title: said,
      // One that comes round has to start somewhere.
      due: due || (repeat === 'once' ? undefined : today),
      repeat: repeat === 'once' ? undefined : repeat,
      bedId: bedId || undefined,
    };
    await save(
      `${row ? 'Changed' : 'Added'}: ${said}`,
      (label) => saveCustomJob(label, fields, row?.id),
      { detail: () => comesUpWords(fields.due, today) },
    );
    onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={row ? 'Change the job' : 'Add a job'}
      actions={
        <Button disabled={!canSave} onClick={() => saveOnce(onSave)}>
          Save
        </Button>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave) saveOnce(onSave);
        }}
      >
        <TextField
          label="What is to be done"
          placeholder="Mend the gate"
          enterKeyHint="done"
          autoComplete="off"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <TextField
          type="date"
          label="By when"
          hint="Leave it empty for any time."
          value={due}
          onChange={(e) => setDue(e.target.value)}
        />
        <SegmentedControl
          label="How often"
          showLabel
          value={repeat}
          options={REPEATS}
          onChange={setRepeat}
        />
        <SelectField
          label="Where"
          value={bedId}
          options={[
            { value: '', label: 'Anywhere on the plot' },
            ...records.beds.map((bed) => ({ value: bed.id, label: bed.name })),
          ]}
          onChange={setBedId}
        />
      </form>
    </Dialog>
  );
}
