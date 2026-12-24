/** Live reads that every component on the screen shares, instead of making one each. */
import { liveQuery, type Subscription } from 'dexie';
import { useSyncExternalStore } from 'react';

/** Moving between screens lets go of a query and asks for it again. It need not start over. */
const KEEP_MS = 10_000;

/** A hook that gives the latest answer to a query, or undefined until there is one. */
export function shared<T>(query: () => Promise<T>): () => T | undefined {
  let answer: { value: T } | { error: unknown } | undefined;
  let subscription: Subscription | undefined;
  let stopping: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const tell = (next: typeof answer) => {
    answer = next;
    for (const listener of listeners) listener();
  };

  const stop = () => {
    subscription?.unsubscribe();
    subscription = undefined;
    answer = undefined; // by the next time it may no longer be true
  };

  const subscribe = (listener: () => void) => {
    clearTimeout(stopping);
    listeners.add(listener);
    subscription ??= liveQuery(query).subscribe({
      next: (value) => tell({ value }),
      error: (error: unknown) => tell({ error }),
    });
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      // After an error, a second try starts afresh.
      stopping = setTimeout(stop, answer && 'error' in answer ? 0 : KEEP_MS);
    };
  };

  return () => {
    const latest = useSyncExternalStore(subscribe, () => answer);
    if (latest && 'error' in latest) throw latest.error; // for the nearest error boundary
    return latest?.value;
  };
}
