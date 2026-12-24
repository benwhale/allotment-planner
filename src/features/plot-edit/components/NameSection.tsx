import { useEffect, useEffectEvent, useState } from 'react';
import type { SheetProps } from '@/app/extensions';
import { TextField } from '@/ui/Fields';
import { rename } from '../edits';
import { useThing } from '../use-thing';

export function NameSection({ target }: SheetProps) {
  const thing = useThing(target)?.thing;
  const [typed, setTyped] = useState<string | null>(null);
  const save = () => {
    const name = typed?.trim();
    setTyped(null);
    if (thing && name && name !== thing.name) void rename(thing, name);
  };
  // Back and Escape close the sheet from under the field, which then gets no blur.
  const saveLast = useEffectEvent(save);
  useEffect(() => () => saveLast(), []);
  if (!thing) return null;
  return (
    <TextField
      label="Name"
      value={typed ?? thing.name}
      autoComplete="off"
      enterKeyHint="done"
      onChange={(e) => setTyped(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}
