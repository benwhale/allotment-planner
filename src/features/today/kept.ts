/** What somebody has said about their visit. The device remembers it, and nobody else needs it. */
import { localKey } from '@/env';

export function kept<T>(name: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(localKey(name)) ?? 'null');
  } catch {
    return null;
  }
}

export function keep(name: string, choice: unknown): void {
  try {
    localStorage.setItem(localKey(name), JSON.stringify(choice));
  } catch {
    // Where storage is blocked or full, it lasts for as long as the screen is open.
  }
}
