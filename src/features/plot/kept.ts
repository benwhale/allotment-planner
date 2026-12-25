/**
 * How the plot is looked at, kept on the device and not with the records: a phone and a desktop
 * suit different ways.
 */
import { localKey } from '@/env';

/** Null when nothing was kept, or when storage is blocked. */
export function readKept(name: string): string | null {
  try {
    return localStorage.getItem(localKey(name));
  } catch {
    return null;
  }
}

/** Null forgets it. Where storage is blocked, it lasts until the app is closed. */
export function keep(name: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(localKey(name));
    else localStorage.setItem(localKey(name), value);
  } catch {
    // Nothing more can be done about it.
  }
}
