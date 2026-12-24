import { useState } from 'react';
import { TextField } from '@/ui/Fields';

/** A name, saved when the field is left or with Enter. Emptied, it goes back to what it was. */
export function NameField({ name, onSave }: { name: string; onSave: (name: string) => void }) {
  const [draft, setDraft] = useState(name);
  const finish = () => {
    const next = draft.trim();
    if (next === '' || next === name) setDraft(name);
    else onSave(next);
  };
  return (
    <TextField
      label="Name"
      value={draft}
      autoComplete="off"
      enterKeyHint="done"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={finish}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}
