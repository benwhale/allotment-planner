import { type ComponentProps, useEffect, useEffectEvent, useRef, useState } from 'react';
import { TextField } from '@/ui/Fields';

/**
 * A line of text in the user's records. It is saved when the field is left, with Enter, and when it
 * goes together with what it stands in, as it does with the phone's Back.
 */
export function SavedText({
  value = '',
  onSave,
  isNeeded = false,
  ...props
}: Pick<ComponentProps<typeof TextField>, 'label' | 'placeholder'> & {
  value: string | undefined;
  /** Without spaces round it. Empty when the user has emptied it. */
  onSave: (text: string) => void;
  /** Emptied, it goes back to what it was, as the name of a bed does. */
  isNeeded?: boolean;
}) {
  const [text, setText] = useState(value);
  const [known, setKnown] = useState(value);
  // Something else can change it: an undo, or 'Horse', which fills in 'Horse manure'.
  if (known !== value) {
    setKnown(value);
    setText(value);
  }
  /** Typed and not saved yet. A field that is left and then goes is saved once. */
  const isTyped = useRef(false);
  const finish = () => {
    if (!isTyped.current) return;
    isTyped.current = false;
    const next = text.trim();
    if (next === '' && isNeeded) setText(value);
    else if (next !== value) onSave(next);
  };
  // One that is taken away while it is being typed in is never told that it was left.
  const onGone = useEffectEvent(finish);
  useEffect(() => () => onGone(), []);
  return (
    <TextField
      {...props}
      value={text}
      autoComplete="off"
      enterKeyHint="done"
      onChange={(e) => {
        isTyped.current = true;
        setText(e.target.value);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      onBlur={finish}
    />
  );
}
