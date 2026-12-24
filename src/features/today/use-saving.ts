import { useState } from 'react';

/**
 * Whether something is being saved, and a way to do so. While it is, the buttons that would save it
 * again are to be disabled, because a quick second press would write everything down twice. They stay
 * so once it is saved: what they stand on goes away then, though not always at once.
 */
export function useSaving(): [
  isSaving: boolean,
  saveOnce: (work: () => Promise<unknown>) => void,
  /** For when it was undone. */
  letAgain: () => void,
] {
  const [isSaving, setSaving] = useState(false);
  const letAgain = () => setSaving(false);
  const saveOnce = (work: () => Promise<unknown>) => {
    setSaving(true);
    void work().catch((error) => {
      // The shell says what went wrong. Here it can be tried again.
      letAgain();
      throw error;
    });
  };
  return [isSaving, saveOnce, letAgain];
}
