import { useState } from 'react';
import { toastUndo, useToday } from '@/app/shell';
import { type RecordPatch, repo } from '@/db';
import { isFresh } from '@/domain/condition';
import { amendmentName } from '@/domain/reasons';
import type { Amendment } from '@/domain/types';
import { Button } from '@/ui/Button';
import { SavedStepper, TextField } from '@/ui/Fields';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { DayChoice } from '../DayChoice';
import { coverNames, hasAmount, hasMaterial, mulchNames, usuals } from './kinds';

const entries = <K extends string>(names: Record<K, string>) =>
  Object.entries(names) as [K, string][];
const optionsOf = <K extends string>(names: Record<K, string>) =>
  entries(names).map(([value, label]) => ({ value, label }));

/** The rest of what can be said about one line of the ledger. Each answer is saved at once. */
export function EntryForm({ entry, onRemoved }: { entry: Amendment; onRemoved: () => void }) {
  const today = useToday();
  const { id, kind, cover, mulch, ph, material, amount, date } = entry;
  const save = (patch: RecordPatch<'amendments'>) =>
    void repo.update('amendments', id, patch, 'Condition');
  const remove = async () => {
    const { historyId } = await repo.remove('amendments', id, 'Condition');
    toastUndo(`Removed: ${amendmentName(kind)}`, historyId);
    onRemoved();
  };
  const fresh = isFresh(entry);
  const usual = usuals[kind];
  const isUsual = (u: { entry: { kind: string; material?: string } }) =>
    u.entry.kind === kind && (u.entry.material === undefined || u.entry.material === material);

  return (
    <div className="flex flex-col gap-5">
      {cover && (
        <SegmentedControl
          label="With what?"
          showLabel
          value={cover}
          options={optionsOf(coverNames)}
          onChange={(next) => save({ cover: next })}
        />
      )}
      {mulch && (
        <SegmentedControl
          label="With what?"
          showLabel
          value={mulch}
          options={optionsOf(mulchNames)}
          onChange={(next) => save({ mulch: next })}
        />
      )}
      {ph !== undefined && (
        <SavedStepper
          label="pH"
          value={ph}
          decimals={1}
          min={3}
          max={10}
          step={0.1}
          onSave={(next) => save({ ph: next })}
        />
      )}
      {kind === 'manure' && (
        <SegmentedControl<'rotted' | 'fresh' | ''>
          label="How rotted was it?"
          showLabel
          value={fresh === undefined ? '' : fresh ? 'fresh' : 'rotted'}
          options={[
            { value: 'rotted', label: 'Well rotted' },
            { value: 'fresh', label: 'Fresh' },
          ]}
          onChange={(next) => save({ fresh: next === 'fresh' })}
        />
      )}
      {usual && (
        <SegmentedControl
          label="What was it?"
          showLabel
          value={usual.find(isUsual)?.label ?? ''}
          options={usual.map(({ label }) => ({ value: label, label }))}
          onChange={(label) => {
            const chosen = usual.find((u) => u.label === label);
            if (chosen) save({ material: undefined, ...chosen.entry });
          }}
        />
      )}
      {hasMaterial(kind) && (
        <Words
          label={usual ? 'Or in your own words' : 'What was it?'}
          value={material}
          onSave={(words) => save({ material: words })}
        />
      )}
      {hasAmount(kind) && (
        <Words
          label="How much?"
          placeholder="Such as 3 barrows"
          value={amount}
          onSave={(words) => save({ amount: words })}
        />
      )}
      <DayChoice date={date} today={today} onChange={(next) => save({ date: next })} />
      <Button variant="quiet" className="-ml-4 self-start" onClick={() => void remove()}>
        Remove this
      </Button>
    </div>
  );
}

/** A line of text that is saved when the user is done with it. */
function Words({
  label,
  placeholder,
  value = '',
  onSave,
}: {
  label: string;
  placeholder?: string;
  value: string | undefined;
  onSave: (words: string | undefined) => void;
}) {
  const [text, setText] = useState(value);
  const [saved, setSaved] = useState(value);
  // Another answer can change it: 'Horse' fills in 'Horse manure'.
  if (saved !== value) {
    setSaved(value);
    setText(value);
  }
  return (
    <TextField
      label={label}
      placeholder={placeholder}
      value={text}
      enterKeyHint="done"
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      onBlur={() => {
        const words = text.trim();
        if (words !== value) onSave(words || undefined);
      }}
    />
  );
}
