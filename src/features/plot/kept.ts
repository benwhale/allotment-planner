/**
 * How the plot is looked at, kept on the device and not with the records: a phone and a desktop
 * suit different ways.
 */
import { localKey } from '@/env';

/** Where storage is blocked or full, a choice is kept here, until the app is closed. */
const unsaved = new Map<string, string | null>();

/** Null when nothing was kept. */
export function readKept(name: string): string | null {
  const latest = unsaved.get(name);
  if (latest !== undefined) return latest;
  try {
    return localStorage.getItem(localKey(name));
  } catch {
    return null;
  }
}

/** Null forgets it. */
export function keep(name: string, value: string | null): void {
  unsaved.delete(name);
  try {
    if (value === null) localStorage.removeItem(localKey(name));
    else localStorage.setItem(localKey(name), value);
  } catch {
    unsaved.set(name, value);
  }
}
