/** Live reads. Each hook returns undefined while loading and leaves out deleted rows. */
import { useLiveQuery } from 'dexie-react-hooks';
import type { Area, Bed, Plot, SettingKey, Settings, Structure, Tree } from '../domain/types';
import { db, repo } from '.';
import type { RecordOf, RecordTable } from './schema';

const isLive = (row: { deletedAt: number | null }) => row.deletedAt === null;

/** Every live row of a table, oldest first. */
export function useRows<T extends RecordTable>(table: T): RecordOf<T>[] | undefined {
  return useLiveQuery(async () => {
    const rows = await db.table<RecordOf<T>, string>(table).orderBy('id').toArray();
    const live = rows.filter(isLive);
    if (table !== 'plots') return live;
    return live.map((p) => repo.withLocation(p as Plot)) as RecordOf<T>[];
  }, [table]);
}

/** Live rows where an indexed field has a value, such as `useRowsWhere('beds', 'plotId', id)`. */
export function useRowsWhere<T extends RecordTable>(
  table: T,
  field: 'plotId' | 'bedId' | 'plantingId' | 'treeId' | 'cropId' | 'date' | 'taskKey',
  value: string | undefined,
): RecordOf<T>[] | undefined {
  return useLiveQuery(async () => {
    if (value === undefined) return [];
    const rows = await db.table<RecordOf<T>, string>(table).where(field).equals(value).toArray();
    return rows.filter(isLive);
  }, [table, field, value]);
}

/** One row; null when it does not exist or was deleted. */
export function useRow<T extends RecordTable>(
  table: T,
  id: string | undefined,
): RecordOf<T> | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null;
    const row = await db.table<RecordOf<T>, string>(table).get(id);
    if (!row || !isLive(row)) return null;
    return (table === 'plots' ? repo.withLocation(row as Plot) : row) as RecordOf<T>;
  }, [table, id]);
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
export function useLayout(): Layout | null | undefined {
  return useLiveQuery(
    () =>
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
      }),
    [],
  );
}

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
