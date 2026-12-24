/** Live reads. Each hook returns undefined while loading and leaves out deleted rows. */
import { liveQuery, type Subscription } from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSyncExternalStore } from 'react';
import type { Area, Bed, Plot, SettingKey, Settings, Structure, Tree } from '../domain/types';
import { db, repo } from '.';
import type { RecordOf, RecordTable } from './schema';

const isLive = (row: { deletedAt: number | null }) => row.deletedAt === null;

/**
 * A live query for one key. `useLiveQuery` alone goes on returning the answer for the last key until
 * the new one arrives, which would show one bed's records under another bed's name.
 */
function useKeyedQuery<T>(query: () => Promise<T>, key: string): T | undefined {
  const answer = useLiveQuery(async () => ({ key, value: await query() }), [key]);
  return answer?.key === key ? answer.value : undefined;
}

/** Every live row of a table, oldest first. */
export function useRows<T extends RecordTable>(table: T): RecordOf<T>[] | undefined {
  return useKeyedQuery(async () => {
    const rows = await db.table<RecordOf<T>, string>(table).orderBy('id').toArray();
    const live = rows.filter(isLive);
    if (table !== 'plots') return live;
    return live.map((p) => repo.withLocation(p as Plot)) as RecordOf<T>[];
  }, table);
}

/** Live rows where an indexed field has a value, such as `useRowsWhere('beds', 'plotId', id)`. */
export function useRowsWhere<T extends RecordTable>(
  table: T,
  field: 'plotId' | 'bedId' | 'plantingId' | 'treeId' | 'cropId' | 'date' | 'taskKey',
  value: string | undefined,
): RecordOf<T>[] | undefined {
  return useKeyedQuery(
    async () => {
      if (value === undefined) return [];
      const rows = await db.table<RecordOf<T>, string>(table).where(field).equals(value).toArray();
      return rows.filter(isLive);
    },
    JSON.stringify([table, field, value ?? null]),
  );
}

/** One row; null when it does not exist or was deleted. */
export function useRow<T extends RecordTable>(
  table: T,
  id: string | undefined,
): RecordOf<T> | null | undefined {
  return useKeyedQuery(
    async () => {
      if (!id) return null;
      const row = await db.table<RecordOf<T>, string>(table).get(id);
      if (!row || !isLive(row)) return null;
      return (table === 'plots' ? repo.withLocation(row as Plot) : row) as RecordOf<T>;
    },
    JSON.stringify([table, id ?? null]),
  );
}

/** The plot being worked on. The app has one plot for now; null before first-run set-up. */
export function usePlot(): Plot | null | undefined {
  return useLiveQuery(async () => {
    const plots = await db.plots.orderBy('id').toArray();
    const plot = plots.find(isLive);
    return plot ? repo.withLocation(plot) : null;
  }, []);
}

export interface Layout {
  plot: Plot;
  areas: Area[];
  beds: Bed[];
  trees: Tree[];
  structures: Structure[];
}

/** Everything drawn on the map apart from plantings, read together so it is never half-updated. */
export const readLayout = (): Promise<Layout | null> =>
  db.transaction('r', [db.plots, db.areas, db.beds, db.trees, db.structures], async () => {
    const plot = (await db.plots.orderBy('id').toArray()).find(isLive);
    if (!plot) return null;
    const here = { plotId: plot.id };
    const byZ = (a: { z: number }, b: { z: number }) => a.z - b.z;
    return {
      plot: repo.withLocation(plot),
      areas: (await db.areas.where(here).toArray()).filter(isLive).sort(byZ),
      beds: (await db.beds.where(here).toArray()).filter(isLive).sort(byZ),
      trees: (await db.trees.where(here).toArray()).filter(isLive),
      structures: (await db.structures.where(here).toArray()).filter(isLive).sort(byZ),
    };
  });

/**
 * One live query for everybody who asks. Two queries for the same thing answer a moment apart, so
 * that for one frame the map and the sheet over it could disagree about where a bed is.
 */
function sharedQuery<T>(query: () => Promise<T>): () => T | undefined {
  let answer: { value?: T; error?: unknown } = {};
  let subscription: Subscription | null = null;
  const listeners = new Set<() => void>();
  const settle = (next: typeof answer) => {
    answer = next;
    for (const listener of [...listeners]) listener();
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    subscription ??= liveQuery(query).subscribe(
      (value) => settle({ value }),
      (error: unknown) => settle({ error }),
    );
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      subscription?.unsubscribe();
      subscription = null;
      answer = {};
    };
  };
  return () => {
    const { value, error } = useSyncExternalStore(subscribe, () => answer);
    if (error) throw error; // for the nearest error boundary, as `useLiveQuery` does
    return value;
  };
}

export const useLayout: () => Layout | null | undefined = sharedQuery(readLayout);

/** A device setting with its default, or undefined while loading. */
export function useSetting<K extends SettingKey>(key: K): Settings[K] | undefined {
  return useLiveQuery(() => repo.getSetting(key), [key]);
}

/** Which way the undo and redo buttons of a scope can go. */
export function useUndoState(scope: string): { canUndo: boolean; canRedo: boolean } {
  return (
    useLiveQuery(async () => {
      const steps = await db.editHistory.where('scope').equals(scope).toArray();
      return {
        canUndo: steps.some((s) => s.undoneSeq === null),
        canRedo: steps.some((s) => s.undoneSeq !== null),
      };
    }, [scope]) ?? { canUndo: false, canRedo: false }
  );
}
