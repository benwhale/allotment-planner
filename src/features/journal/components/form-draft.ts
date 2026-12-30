import { useState } from 'react';
import type { Place } from '../model/entries';

/**
 * What was filled in and not saved, for as long as the app is open. The plot stays in reach beside a
 * form, and a press on it takes the form away. It is there again when the form is.
 */
export type FormDraft = Map<string, unknown>;
const drafts = new Map<string, FormDraft>();

/** The draft of a new entry, one for each place that it is written at. A change of an old one has none. */
export function useFormDraft(kind: string, place: Place | undefined, isNew: boolean): FormDraft {
  const [draft] = useState((): FormDraft => {
    if (!isNew) return new Map();
    const key = [kind, ...Object.entries(place ?? {}).flat()].join(' ');
    const found = drafts.get(key) ?? new Map();
    drafts.set(key, found);
    return found;
  });
  return draft;
}

/** Like `useState`, for a field of that draft. Once it is saved, clear the draft. */
export function useDraftField<T>(draft: FormDraft, name: string, initial: T) {
  // What it starts from is not kept: today is another day tomorrow.
  const [start] = useState(() => initial);
  const [value, setValue] = useState(() => (draft.has(name) ? (draft.get(name) as T) : start));
  const set = (change: T | ((now: T) => T)) => {
    // From the draft and not from the screen: a photo can be ready after the form has gone.
    const now = draft.has(name) ? (draft.get(name) as T) : start;
    const next = change instanceof Function ? change(now) : change;
    if (Object.is(next, start)) draft.delete(name);
    else draft.set(name, next);
    setValue(() => next);
  };
  return [value, set] as const;
}
