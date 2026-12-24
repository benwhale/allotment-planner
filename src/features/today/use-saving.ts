import { useState } from 'react';

/**
 * Whether something is being saved, and a way to do so. While it is, the buttons that would save it
 * again are to be disabled, because a quick second press would write everything down twice.
 */
export function useSaving(): [isSaving: boolean, saveOnce: (work: () => Promise<void>) => void] {
  const [isSaving, setSaving] = useState(false);
  const saveOnce = (work: () => Promise<void>) => {
    setSaving(true);
    void work().finally(() => setSaving(false));
  };
  return [isSaving, saveOnce];
}
