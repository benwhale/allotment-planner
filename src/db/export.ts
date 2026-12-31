/**
 * Backup files: one JSON file with every record, including deleted ones so that a later sync can
 * tell them apart from missing ones. Photos are left out (docs/03-architecture.md §4.6), as are
 * settings, weather and undo history, which belong to the device.
 */
import { z } from 'zod';
import type { Photo, SyncMeta } from '../domain/types';
import { type Migration, migrations } from './migrations';
import { type AllotmentDb, type RecordTable, recordSchemas, recordTables } from './schema';

const APP = 'allotment-planner';
const backupTables: RecordTable[] = recordTables.filter((t) => t !== 'photos');

const BackupSchema = z.object({
  app: z.literal(APP),
  schemaVersion: z.int().positive(),
  exportedAt: z.iso.datetime(),
  tables: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
});
export type Backup = z.infer<typeof BackupSchema>;

export type ImportProblem = 'not-a-backup' | 'newer-version' | 'damaged';

export class ImportError extends Error {
  readonly problem: ImportProblem;
  /** Technical detail, such as which row failed. */
  readonly detail: string;
  constructor(problem: ImportProblem, detail = '') {
    super(`Backup could not be read (${problem}) ${detail}`.trim());
    this.name = 'ImportError';
    this.problem = problem;
    this.detail = detail;
  }
}

export interface BackupContents {
  exportedAt: string;
  rows: Partial<Record<RecordTable, SyncMeta[]>>;
  /** Rows that are not deleted, by table, to show before importing. */
  counts: Partial<Record<RecordTable, number>>;
}

export async function exportBackup(
  db: AllotmentDb,
  now: number,
  steps: readonly Migration[] = migrations,
): Promise<Backup> {
  const tables: Backup['tables'] = {};
  await db.transaction('r', backupTables, async () => {
    for (const table of backupTables) {
      tables[table] = await db.table(table).orderBy('id').toArray();
    }
  });
  return {
    app: APP,
    schemaVersion: steps.at(-1)?.version ?? 0,
    exportedAt: new Date(now).toISOString(),
    tables,
  };
}

/** The tables a backup of this version must have. */
function tablesAt(steps: readonly Migration[], version: number): RecordTable[] {
  const names = steps.filter((s) => s.version <= version).flatMap((s) => Object.keys(s.stores));
  return backupTables.filter((t) => names.includes(t));
}

/** Checks a backup completely, bringing older ones up to date, before anything is written. */
export function readBackup(text: string, steps: readonly Migration[] = migrations): BackupContents {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ImportError('not-a-backup', 'not JSON');
  }
  const parsed = BackupSchema.safeParse(json);
  if (!parsed.success) throw new ImportError('not-a-backup', z.prettifyError(parsed.error));
  const backup = parsed.data;
  if (backup.schemaVersion > (steps.at(-1)?.version ?? 0)) throw new ImportError('newer-version');

  const upgrades = steps.filter((s) => s.version > backup.schemaVersion);
  const rows: BackupContents['rows'] = {};
  const counts: BackupContents['counts'] = {};
  const missing = tablesAt(steps, backup.schemaVersion).filter((t) => !backup.tables[t]);
  if (missing.length > 0) throw new ImportError('damaged', `missing ${missing.join(', ')}`);

  for (const [name, source] of Object.entries(backup.tables)) {
    if (!backupTables.includes(name as RecordTable)) {
      throw new ImportError('damaged', `unknown table "${name}"`);
    }
    const table = name as RecordTable;
    const seen = new Set<string>();
    rows[table] = source.map((raw, i) => {
      const upgraded = upgrades.reduce((row, s) => s.upgradeRow?.(table, row) ?? row, raw);
      const result = recordSchemas[table].safeParse(upgraded);
      if (!result.success) {
        throw new ImportError('damaged', `${table}[${i}]: ${z.prettifyError(result.error)}`);
      }
      if (seen.has(result.data.id)) {
        throw new ImportError('damaged', `${table}[${i}]: repeated id`);
      }
      seen.add(result.data.id);
      return result.data;
    });
    counts[table] = rows[table]?.filter((r) => r.deletedAt === null).length ?? 0;
  }
  // Replacing everything with nothing helps nobody.
  if (!counts.plots) throw new ImportError('damaged', 'no plot');
  return { exportedAt: backup.exportedAt, rows, counts };
}

/**
 * Writes a checked backup. 'replace' makes the records match the file exactly. 'merge' keeps the
 * newer version of each record. Either way it all succeeds or nothing changes. Photos already on
 * the device stay. Called through `repo.importBackup`, which handles where the location may go.
 */
export async function writeBackup(
  db: AllotmentDb,
  contents: BackupContents,
  mode: 'replace' | 'merge',
  prepare: (table: RecordTable, row: SyncMeta) => SyncMeta = (_, row) => row,
): Promise<void> {
  await db.transaction('rw', [...backupTables, 'editHistory'], async () => {
    for (const table of backupTables) {
      const incoming = contents.rows[table] ?? [];
      const store = db.table<SyncMeta, string>(table);
      if (mode === 'replace') {
        await store.clear();
        await store.bulkPut(incoming.map((row) => prepare(table, row)));
        continue;
      }
      const existing = await store.bulkGet(incoming.map((row) => row.id));
      const newer = incoming.filter((row, i) => {
        const mine = existing[i];
        if (!mine) return true;
        return (
          row.updatedAt > mine.updatedAt || (row.updatedAt === mine.updatedAt && row.rev > mine.rev)
        );
      });
      await store.bulkPut(newer.map((row) => prepare(table, row)));
    }
    await db.table('editHistory').clear();
  });
}

/** Every table whose rows have `photoIds`. A photo that none of them shows is let go of. */
const photoTables = (db: AllotmentDb) => [
  db.notes,
  db.problemLogs,
  db.observations,
  db.seedPackets,
];

/**
 * The photos that the journal and the seed packets show, wherever the pictures are. Or, with a time, those
 * of entries and packets that were deleted before it.
 */
export async function shownPhotos(db: AllotmentDb, deletedBefore?: number): Promise<Set<string>> {
  const isMeant = ({ deletedAt }: { deletedAt: number | null }) =>
    deletedBefore === undefined
      ? deletedAt === null
      : deletedAt !== null && deletedAt < deletedBefore;
  const tables = photoTables(db);
  const found = await Promise.all(tables.map((table) => table.filter(isMeant).toArray()));
  return new Set(found.flat().flatMap((row) => row.photoIds ?? []));
}

/**
 * Puts photos from a file back under their own ids. One that the device has already stays as is, and
 * one that was deleted here only comes back if an entry or a packet still shows it.
 */
export async function restorePhotos(db: AllotmentDb, photos: readonly Photo[]): Promise<number> {
  return db.transaction('rw', [db.photos, ...photoTables(db)], async () => {
    const shown = await shownPhotos(db);
    const known = await db.photos.bulkGet(photos.map(({ id }) => id));
    const missing = photos.filter(
      ({ id }, i) => !known[i] || (known[i].deletedAt !== null && shown.has(id)),
    );
    await db.photos.bulkPut(missing);
    return missing.length;
  });
}
