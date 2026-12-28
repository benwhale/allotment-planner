/**
 * Live reads. Each hook returns undefined while loading and leaves out deleted rows. A table that has
 * been asked for once stays in memory, so the next screen has it at once (see live.ts).
 */
import { useMemo } from 'react';
import {
  type Area,
  type Bed,
  defaultSettings,
  type Plot,
  type SettingKey,
  type Settings,
  type Structure,
  type Tree,
} from '../domain/types';
import { db, repo } from '.';
import { createLive, type Live, readShared, shared, useAnswer } from './live';
import { type RecordOf, type RecordTable, recordTables, type SyncClash } from './schema';

const isLive = (row: { deletedAt: number | null }) => row.deletedAt === null;

/** One live answer for each key, made when it is first asked for. */
function onePer<K, T>(make: (key: K) => Live<T>): (key: K) => Live<T> {
  const made = new Map<K, Live<T>>();
  return (key) => {
    const live = made.get(key) ?? make(key);
    made.set(key, live);
    return live;
  };
}

/** Photos are too large to keep in memory together. */
type ListedTable = Exclude<RecordTable, 'photos'>;

const rowsOf = onePer((table: ListedTable) =>
  createLive([table], async () => {
    const rows = await db.table<RecordOf<ListedTable>, string>(table).orderBy('id').toArray();
    const live = rows.filter(isLive);
    return table === 'plots' ? live.map((plot) => repo.withLocation(plot as Plot)) : live;
  }),
);

/** Every live row of a table, oldest first. */
export function useRows<T extends ListedTable>(table: T): RecordOf<T>[] | undefined {
  return useAnswer(rowsOf(table) as Live<RecordOf<T>[]>);
}

/** What others say something about, and which can be removed all the same. */
const placeTables = ['beds', 'trees', 'plantings'] as const;
type PlaceTable = (typeof placeTables)[number];

const removedOf = onePer((table: PlaceTable) =>
  createLive([table], async () =>
    (await db.table<RecordOf<PlaceTable>, string>(table).toArray()).filter((row) => !isLive(row)),
  ),
);

/** What was removed from the plot. The harvests and notes about it still stand. */
export function useRemoved<T extends PlaceTable>(table: T): RecordOf<T>[] | undefined {
  return useAnswer(removedOf(table) as Live<RecordOf<T>[]>);
}

/** Live rows where a field has a value, such as `useRowsWhere('beds', 'plotId', id)`. */
export function useRowsWhere<T extends ListedTable>(
  table: T,
  field: 'plotId' | 'bedId' | 'plantingId' | 'treeId' | 'cropId' | 'date' | 'taskKey',
  value: string | undefined,
): RecordOf<T>[] | undefined {
  const rows = useRows(table);
  return useMemo(
    () =>
      value === undefined ? [] : rows?.filter((row) => row[field as keyof typeof row] === value),
    [rows, field, value],
  );
}

/** One row; null when it does not exist or was deleted. */
export function useRow<T extends ListedTable>(
  table: T,
  id: string | undefined,
): RecordOf<T> | null | undefined {
  const rows = useRows(table);
  return useMemo(() => {
    const row = rows?.find((row) => row.id === id);
    // One that was added a moment ago is not among them until the change has been read.
    return row ?? (!rows || rowsOf(table).isBehind() ? undefined : null);
  }, [table, rows, id]);
}

/** The plot being worked on. The app has one plot for now; null before first-run set-up. */
export function usePlot(): Plot | null | undefined {
  const plots = useRows('plots');
  return plots && (plots[0] ?? null);
}

export interface Layout {
  plot: Plot;
  areas: Area[];
  beds: Bed[];
  trees: Tree[];
  structures: Structure[];
}

export const layoutTables = ['plots', 'areas', 'beds', 'trees', 'structures'] as const;

/** Everything drawn on the map apart from plantings, read together so it is never half-updated. */
export const readLayout = (): Promise<Layout | null> =>
  db.transaction('r', layoutTables, async () => {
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

export const useLayout: () => Layout | null | undefined = shared(layoutTables, readLayout);

const settingOf = onePer((key: SettingKey) => createLive(['settings'], () => repo.getSetting(key)));

/** A device setting with its default, or undefined while loading. */
export function useSetting<K extends SettingKey>(key: K): Settings[K] | undefined {
  return useAnswer(settingOf(key) as Live<Settings[K]>);
}

/** What sync had to set aside because two devices changed the same thing. The latest comes first. */
export const useSyncClashes: () => SyncClash[] | undefined = shared(['syncClashes'], () =>
  db.syncClashes.orderBy('id').reverse().toArray(),
);

const undoIn = onePer((scope: string) =>
  createLive(['editHistory'], async () => {
    const steps = await db.editHistory.where('scope').equals(scope).toArray();
    return {
      canUndo: steps.some((s) => s.undoneSeq === null),
      canRedo: steps.some((s) => s.undoneSeq !== null),
    };
  }),
);

/** Which way the undo and redo buttons of a scope can go. */
export function useUndoState(scope: string): { canUndo: boolean; canRedo: boolean } {
  return useAnswer(undoIn(scope)) ?? { canUndo: false, canRedo: false };
}

/** Settles when those buttons know of everything that has been stored by now. */
export const undoStateReady = (scope: string): Promise<void> => undoIn(scope).ready();

/** Reads what the screens show before the first of them does, so that none of them starts empty. */
export async function readAhead(): Promise<void> {
  const tables = recordTables.filter((table) => table !== 'photos');
  const settings = Object.keys(defaultSettings) as SettingKey[];
  const answers = [
    ...tables.map(rowsOf),
    ...placeTables.map(removedOf),
    ...settings.map(settingOf),
  ];
  await Promise.all([readShared(), ...answers.map((live) => live.ready())]);
}
