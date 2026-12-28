/**
 * Live answers from the database. Everyone who asks the same question shares one, and it is kept up
 * to date when the screen that asked has gone. So a screen that opens has its records in its first
 * picture, instead of starting as an empty page each time.
 */
import { Dexie } from 'dexie';
import { useMemo, useSyncExternalStore } from 'react';
import { db } from '.';
import type { RecordTable } from './schema';

type Answer<T> = { value: T } | { error: unknown };
type TableName = RecordTable | 'settings' | 'editHistory' | 'syncClashes';

export interface Live<T> {
  /** Starts reading if nobody has asked before, or if that failed. */
  subscribe(listener: () => void): () => void;
  /** The latest answer. Undefined until there is one. */
  read(): Answer<T> | undefined;
  /** Whether that is out of date: a change is being read, or reading has failed. */
  isBehind(): boolean;
  /** Settles when an answer has come. */
  ready(): Promise<void>;
}

interface Follower {
  tables: readonly TableName[];
  /** Has anyone ever asked? */
  isAsked(): boolean;
  hasFailed(): boolean;
  /** From now on the answer is out of date. */
  fallBehind(): void;
  /** Reads the new answer, and gives back what tells everyone about it. */
  catchUp(): Promise<() => void>;
}
const followers: Follower[] = [];

/**
 * Reads later, because a change is announced from inside the transaction that made it. Everyone is
 * told in one go, so that a screen does not draw one half of a change before the other.
 */
function readAgain(behind: Follower[]): void {
  for (const it of behind) it.fallBehind();
  setTimeout(async () => {
    for (const tell of await Promise.all(behind.map((it) => it.catchUp()))) tell();
  });
}

// Comes before the code that awaits the change goes on, so nothing can be asked in between. `all` is
// for a page that the browser had put away and brings back.
Dexie.on('storagemutated', (changes) => {
  const isChanged = (table: TableName) =>
    'all' in changes ||
    Object.keys(changes).some((part) => part.startsWith(`idb://${db.name}/${table}/`));
  readAgain(followers.filter((it) => it.isAsked() && it.tables.some(isChanged)));
});

// A phone may cut a read short when it puts the app away. It is done again when the app is back.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') readAgain(followers.filter((it) => it.hasFailed()));
});

/** The query sees these tables only. If it needs another one it fails, and does not miss changes. */
export function createLive<T>(tables: readonly TableName[], query: () => Promise<T>): Live<T> {
  let answer: Answer<T> | undefined;
  let state: 'unasked' | 'failed' | 'reading' | 'read' = 'unasked';
  let turn = 0;
  const listeners = new Set<() => void>();

  const catchUp = async () => {
    const thisTurn = ++turn;
    let latest: Answer<T>;
    try {
      latest = { value: await db.transaction('r', tables, query) };
    } catch (error) {
      latest = { error };
    }
    return () => {
      if (thisTurn !== turn) return; // something has changed since, and is being read
      state = 'error' in latest ? 'failed' : 'read';
      if ('error' in latest && isClosing(latest.error)) return;
      answer = latest;
      for (const listener of [...listeners]) listener();
    };
  };
  const follower: Follower = {
    tables,
    isAsked: () => state !== 'unasked',
    hasFailed: () => state === 'failed',
    fallBehind() {
      state = 'reading';
      turn++;
    },
    catchUp,
  };
  followers.push(follower);

  const live: Live<T> = {
    subscribe(listener) {
      listeners.add(listener);
      if (state === 'unasked' || state === 'failed') readAgain([follower]);
      return () => listeners.delete(listener);
    },
    read: () => answer,
    isBehind: () => state !== 'read',
    ready: () =>
      new Promise((done) => {
        if (state === 'read') return done();
        const leave = live.subscribe(() => {
          leave();
          done();
        });
      }),
  };
  return live;
}

/** The browser puts the page away, or another tab has a newer app. No reason to show an error. */
const isClosing = (error: unknown) =>
  error instanceof Error && ['DatabaseClosedError', 'AbortError'].includes(error.name);

/** The answer, or undefined while loading. An error is thrown, for the nearest error boundary. */
export function useAnswer<T>(live: Live<T>): T | undefined {
  // Who comes while a change is being read waits for it: by the old answer, a bed that was added a
  // moment ago would not exist. Who had the old answer already keeps it until then.
  const tooOld = useMemo(() => (live.isBehind() ? live.read() : undefined), [live]);
  const latest = useSyncExternalStore(live.subscribe, live.read);
  if (!latest || latest === tooOld) return undefined;
  if ('error' in latest) throw latest.error;
  return latest.value;
}

const everyShared: Live<unknown>[] = [];

/**
 * A hook that gives the latest answer to a query, or undefined until there is one. The query reads
 * all it needs in one go, so that no half of a change ever shows.
 */
export function shared<T>(tables: readonly TableName[], query: () => Promise<T>) {
  const live = createLive(tables, query);
  everyShared.push(live);
  return (): T | undefined => useAnswer(live);
}

export const readShared = () => Promise.all(everyShared.map((live) => live.ready()));
