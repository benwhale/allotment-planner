/**
 * The only way to write to the database (docs/03-architecture.md §3 rule 4).
 *
 * Every change to the user's records happens in `repo.transaction(label, fn)`. It validates each
 * row, stamps sync metadata, keeps derived fields in step (§4.6) and records one undo step.
 */
import { v7 as uuidv7 } from 'uuid';
import { type ZodError, z } from 'zod';
import { DEFAULT_TIME_ZONE, dateInZone } from '../domain/dates';
import { clipRegion, unrotatedBounds } from '../domain/geometry';
import {
  type Amendment,
  type Bed,
  type ClimateStats,
  ClimateStatsSchema,
  defaultSettings,
  type New,
  type Plot,
  type PlotLocation,
  type SettingKey,
  type Settings,
  SettingsSchema,
  type SyncMeta,
  type WeatherDay,
  WeatherDaySchema,
} from '../domain/types';
import { type BackupContents, writeBackup } from './export';
import {
  type AllotmentDb,
  type EditHistoryEntry,
  type HistoryRow,
  type RecordOf,
  type RecordTable,
  recordSchemas,
  recordTables,
} from './schema';

/** What a feature supplies for a new row. */
export type NewRecord<T extends RecordTable> = New<RecordOf<T>>;
/** Fields to change. A field set to undefined is removed. */
export type RecordPatch<T extends RecordTable> = Partial<NewRecord<T>>;

export interface Tx {
  /** The live row, or undefined when it is missing or deleted. */
  get<T extends RecordTable>(table: T, id: string): Promise<RecordOf<T> | undefined>;
  add<T extends RecordTable>(table: T, data: NewRecord<T>): Promise<RecordOf<T>>;
  update<T extends RecordTable>(table: T, id: string, patch: RecordPatch<T>): Promise<RecordOf<T>>;
  /** Marks a row as deleted. Deleting a bed also deletes its plantings. */
  remove(table: RecordTable, id: string): Promise<void>;
}

export interface TransactionOptions {
  /** Groups undo steps, so the map editor can undo layout edits without undoing a watering. */
  scope?: string;
  /** false leaves no undo step, for first-run set-up. */
  undoable?: boolean;
}

export interface TransactionResult<R> {
  result: R;
  /** Pass to `undo` to take back exactly this change. Null when nothing changed. */
  historyId: number | null;
}

export type UndoResult =
  { ok: true; label: string } | { ok: false; reason: 'nothing' | 'changed-since' };

export class InvalidRecordError extends Error {
  readonly table: string;
  constructor(table: string, error: ZodError) {
    super(`Not a valid row for "${table}": ${z.prettifyError(error)}`);
    this.name = 'InvalidRecordError';
    this.table = table;
  }
}

export interface RepoOptions {
  now?: () => number;
  /**
   * For origins shared with other people's pages (raw.githack.com): the plot's location stays in
   * this object and never reaches storage.
   */
  locationInMemoryOnly?: boolean;
}

const HISTORY_LIMIT = 100;

type AnyRow = SyncMeta & Record<string, unknown>;

function withoutUndefined<T extends object>(row: T): T {
  return Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)) as T;
}

/** Equal in content, ignoring key order and the bookkeeping that every write changes. */
function sameContent(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((k) => sameContent(left[k], right[k]));
}

const isCoverChange = (a: Pick<Amendment, 'kind'>) =>
  a.kind === 'covered' || a.kind === 'uncovered';
const isMulchChange = (a: Pick<Amendment, 'kind'>) =>
  a.kind === 'mulch' || a.kind === 'mulch-removed';

export function createRepo(db: AllotmentDb, options: RepoOptions = {}) {
  const now = options.now ?? Date.now;
  const memoryLocations = new Map<string, PlotLocation>();

  const allTables = () => [...recordTables.map((t) => db.table(t)), db.table('editHistory')];

  function parse<T extends RecordTable>(table: T, row: unknown): RecordOf<T> {
    const parsed = recordSchemas[table].safeParse(row);
    if (!parsed.success) throw new InvalidRecordError(table, parsed.error);
    return withoutUndefined(parsed.data) as RecordOf<T>;
  }

  /** Fills in a location that is held in memory only. Reads of plots go through this. */
  function withLocation(plot: Plot): Plot {
    const location = memoryLocations.get(plot.id);
    return location ? { ...plot, location } : plot;
  }

  function keepLocationOut(row: AnyRow): AnyRow {
    if (!options.locationInMemoryOnly) return row;
    const { location, ...rest } = row;
    if (location) memoryLocations.set(row.id, location as PlotLocation);
    else memoryLocations.delete(row.id);
    return rest as AnyRow;
  }

  async function transaction<R>(
    label: string,
    fn: (tx: Tx) => Promise<R> | R,
    { scope = 'general', undoable = true }: TransactionOptions = {},
  ): Promise<TransactionResult<R>> {
    return db.transaction('rw', allTables(), async () => {
      const before = new Map<string, HistoryRow>();
      const after = new Map<string, HistoryRow>();

      const read = (table: RecordTable, id: string) => db.table<AnyRow, string>(table).get(id);

      const live = async (table: RecordTable, id: string) => {
        const row = await read(table, id);
        if (!row || row.deletedAt !== null) throw new Error(`No live row ${id} in "${table}"`);
        return row;
      };

      /** Writes a row as given, remembering what was there for undo. */
      const write = async (table: RecordTable, previous: AnyRow | undefined, next: AnyRow) => {
        const row = table === 'plots' ? keepLocationOut(next) : next;
        const key = `${table}:${row.id}`;
        if (!before.has(key)) before.set(key, historyRow(table, row.id, previous));
        after.set(key, historyRow(table, row.id, row));
        await db.table(table).put(row);
      };

      const insert = async (table: RecordTable, data: object) => {
        const at = now();
        const meta: SyncMeta = {
          id: uuidv7(),
          createdAt: at,
          updatedAt: at,
          deletedAt: null,
          rev: 1,
        };
        const row = parse(table, { ...data, ...meta }) as AnyRow;
        await write(table, undefined, row);
        return row;
      };

      const change = async (table: RecordTable, id: string, patch: object) => {
        const previous = await live(table, id);
        const current = table === 'plots' ? withLocation(previous as unknown as Plot) : previous;
        const { id: _, createdAt, deletedAt, rev } = previous;
        const row = parse(table, {
          ...current,
          ...patch,
          id,
          createdAt,
          deletedAt,
          updatedAt: now(),
          rev: rev + 1,
        }) as AnyRow;
        await write(table, previous, row);
        return { previous, row };
      };

      const erase = async (table: RecordTable, id: string) => {
        const previous = await live(table, id);
        const at = now();
        const row = { ...previous, deletedAt: at, updatedAt: at, rev: previous.rev + 1 };
        await write(table, previous, row);
        return previous;
      };

      // ── Derived fields (§4.6) ────────────────────────────────────────────────

      const todayAt = async (plotId: string) => {
        const plot = (await read('plots', plotId)) as Plot | undefined;
        const zone = plot && withLocation(plot).location?.timezone;
        return dateInZone(now(), zone ?? DEFAULT_TIME_ZONE);
      };

      /** A changed cover or mulch on a bed becomes a dated line in its ledger. */
      const logBedSurface = async (bed: Bed, previous: Pick<Bed, 'cover' | 'mulch'>) => {
        if (bed.cover === previous.cover && bed.mulch === previous.mulch) return;
        const base = { bedId: bed.id, date: await todayAt(bed.plotId) };
        if (bed.cover !== previous.cover) {
          await insert(
            'amendments',
            bed.cover === 'open'
              ? { ...base, kind: 'uncovered' }
              : { ...base, kind: 'covered', cover: bed.cover },
          );
        }
        if (bed.mulch !== previous.mulch) {
          await insert(
            'amendments',
            bed.mulch === 'none'
              ? { ...base, kind: 'mulch-removed' }
              : { ...base, kind: 'mulch', mulch: bed.mulch },
          );
        }
      };

      /** A changed ledger sets the bed's current cover or mulch from its latest line. */
      const refreshBedSurface = async (bedId: string, cover: boolean, mulch: boolean) => {
        const bed = (await read('beds', bedId)) as Bed | undefined;
        if (!bed || bed.deletedAt !== null) return;
        const today = await todayAt(bed.plotId);
        const ledger = (await db.amendments.where('bedId').equals(bedId).toArray())
          .filter((a) => a.deletedAt === null && a.date <= today)
          .sort(
            (a, b) =>
              a.date.localeCompare(b.date) || a.createdAt - b.createdAt || a.id.localeCompare(b.id),
          );
        const patch: Partial<Bed> = {};
        if (cover) patch.cover = ledger.findLast(isCoverChange)?.cover ?? 'open';
        if (mulch) patch.mulch = ledger.findLast(isMulchChange)?.mulch ?? 'none';
        if (sameContent({ ...bed, ...patch }, bed)) return;
        await change('beds', bedId, patch);
      };

      /** Plantings are trimmed to a bed that got smaller, and flagged for the user to check. */
      const clipPlantings = async (bed: Bed, previous: Bed) => {
        const size = unrotatedBounds(bed.shape);
        const old = unrotatedBounds(previous.shape);
        if (size.w >= old.w && size.h >= old.h) return;
        for (const planting of await db.plantings.where('bedId').equals(bed.id).toArray()) {
          if (planting.deletedAt !== null || !planting.region) continue;
          const region = clipRegion(planting.region, size);
          if (region === planting.region) continue;
          await change('plantings', planting.id, {
            region: region ?? undefined,
            needsConfirm: true,
          });
        }
      };

      const refreshFor = (...rows: (Amendment | undefined)[]) => {
        const touched = rows.filter((a) => a !== undefined);
        const beds = new Set(touched.map((a) => a.bedId));
        return Promise.all(
          [...beds].map((bedId) =>
            refreshBedSurface(bedId, touched.some(isCoverChange), touched.some(isMulchChange)),
          ),
        );
      };

      const tx: Tx = {
        async get(table, id) {
          const row = await read(table, id);
          if (!row || row.deletedAt !== null) return undefined;
          return (table === 'plots' ? withLocation(row as unknown as Plot) : row) as never;
        },
        async add(table, data) {
          const row = await insert(table, data);
          if (table === 'beds') {
            await logBedSurface(row as unknown as Bed, { cover: 'open', mulch: 'none' });
          }
          if (table === 'amendments') await refreshFor(row as unknown as Amendment);
          return row as never;
        },
        async update(table, id, patch) {
          const { previous, row } = await change(table, id, patch);
          if (table === 'beds') {
            const [bed, old] = [row, previous] as unknown as [Bed, Bed];
            await logBedSurface(bed, old);
            await clipPlantings(bed, old);
          }
          if (table === 'amendments') {
            await refreshFor(previous as unknown as Amendment, row as unknown as Amendment);
          }
          return row as never;
        },
        async remove(table, id) {
          const previous = await erase(table, id);
          if (table === 'beds') {
            for (const planting of await db.plantings.where('bedId').equals(id).toArray()) {
              if (planting.deletedAt === null) await erase('plantings', planting.id);
            }
          }
          if (table === 'amendments') await refreshFor(previous as unknown as Amendment);
        },
      };

      const result = await fn(tx);
      if (!undoable || after.size === 0) return { result, historyId: null };

      // A new change makes the undone steps of the same scope unreachable.
      const inScope = db.editHistory.where('scope').equals(scope);
      await inScope.filter((e) => e.undone).delete();
      const historyId = await db.editHistory.add({
        at: now(),
        label,
        scope,
        undone: false,
        before: [...before.values()],
        after: [...after.values()],
      });
      const surplus = (await db.editHistory.count()) - HISTORY_LIMIT;
      if (surplus > 0) await db.editHistory.orderBy('id').limit(surplus).delete();
      return { result, historyId };
    });
  }

  function historyRow(table: RecordTable, id: string, row: AnyRow | undefined): HistoryRow {
    if (!row || row.deletedAt !== null) return { table, id, row: null };
    // Photo files never change, so the history keeps only the record around them.
    if (table !== 'photos') return { table, id, row };
    const { blob: _, ...rest } = row;
    return { table, id, row: rest };
  }

  /** Puts `target` back where the database still holds `expected`. */
  async function restore(expected: HistoryRow[], target: HistoryRow[]): Promise<boolean> {
    const content = (row: unknown) => {
      if (row === null) return null;
      const { updatedAt: _u, rev: _r, ...rest } = row as AnyRow;
      return rest;
    };
    const current = await Promise.all(
      expected.map((e) => db.table<AnyRow, string>(e.table).get(e.id)),
    );
    const unchanged = expected.every((e, i) =>
      sameContent(content(historyRow(e.table, e.id, current[i]).row), content(e.row)),
    );
    if (!unchanged) return false;

    // Taking back a new bed must not strand crops that were planted in it afterwards.
    const covered = new Set(expected.map((e) => e.id));
    for (const t of target) {
      if (t.table !== 'beds' || t.row !== null) continue;
      const planted = await db.plantings.where('bedId').equals(t.id).toArray();
      if (planted.some((p) => p.deletedAt === null && !covered.has(p.id))) return false;
    }

    for (const [i, t] of target.entries()) {
      const row = current[i];
      if (!row) return false;
      const stamp = { updatedAt: now(), rev: row.rev + 1 };
      await db.table(t.table).put(
        t.row === null
          ? { ...row, ...stamp, deletedAt: stamp.updatedAt }
          : {
              ...(t.row as AnyRow),
              ...(t.table === 'photos' ? { blob: row.blob } : {}),
              ...stamp,
            },
      );
    }
    return true;
  }

  async function step(entry: EditHistoryEntry | undefined, undo: boolean): Promise<UndoResult> {
    if (!entry || entry.undone === undo) return { ok: false, reason: 'nothing' };
    const done = undo
      ? await restore(entry.after, entry.before)
      : await restore(entry.before, entry.after);
    if (!done) return { ok: false, reason: 'changed-since' };
    await db.editHistory.update(entry.id, { undone: undo });
    return { ok: true, label: entry.label };
  }

  return {
    transaction,
    withLocation,

    /** Shorthand for a transaction with one new row. */
    async add<T extends RecordTable>(
      table: T,
      data: NewRecord<T>,
      label = 'Add',
      opts?: TransactionOptions,
    ) {
      return transaction(label, (tx) => tx.add(table, data), opts);
    },
    async update<T extends RecordTable>(
      table: T,
      id: string,
      patch: RecordPatch<T>,
      label = 'Change',
      opts?: TransactionOptions,
    ) {
      return transaction(label, (tx) => tx.update(table, id, patch), opts);
    },
    async remove(table: RecordTable, id: string, label = 'Delete', opts?: TransactionOptions) {
      return transaction(label, (tx) => tx.remove(table, id), opts);
    },

    /**
     * Takes back one step by its id (for a toast), or the latest step in a scope (for an undo
     * button). Refuses with 'changed-since' when a later change touched the same rows.
     */
    async undo(target: { historyId: number } | { scope: string }): Promise<UndoResult> {
      return db.transaction('rw', allTables(), async () => {
        const entry =
          'historyId' in target
            ? await db.editHistory.get(target.historyId)
            : await db.editHistory
                .where('scope')
                .equals(target.scope)
                .filter((e) => !e.undone)
                .last();
        return step(entry, true);
      });
    },

    /** Puts back the step that was undone most recently in a scope. */
    async redo({ scope }: { scope: string }): Promise<UndoResult> {
      return db.transaction('rw', allTables(), async () => {
        const entry = await db.editHistory
          .where('scope')
          .equals(scope)
          .filter((e) => e.undone)
          .first();
        return step(entry, false);
      });
    },

    /** Writes a backup that `readBackup` has checked. Clears the undo history. */
    async importBackup(contents: BackupContents, mode: 'replace' | 'merge'): Promise<void> {
      if (mode === 'replace') memoryLocations.clear();
      await writeBackup(db, contents, mode, (table, row) =>
        table === 'plots' ? keepLocationOut(row as AnyRow) : row,
      );
    },

    // ── Settings and caches: no history, no sync ───────────────────────────────

    async getSetting<K extends SettingKey>(key: K): Promise<Settings[K]> {
      const stored = await db.settings.get(key);
      const parsed = SettingsSchema.shape[key].safeParse(stored?.value);
      return (parsed.success ? parsed.data : defaultSettings[key]) as Settings[K];
    },
    async setSetting<K extends SettingKey>(key: K, value: Settings[K]): Promise<void> {
      await db.settings.put({ key, value: SettingsSchema.shape[key].parse(value) });
    },
    async putWeatherDays(days: WeatherDay[]): Promise<void> {
      await db.weatherDays.bulkPut(days.map((d) => withoutUndefined(WeatherDaySchema.parse(d))));
    },
    async putClimateStats(stats: ClimateStats): Promise<void> {
      await db.climateStats.put(ClimateStatsSchema.parse(stats));
    },
  };
}

export type Repo = ReturnType<typeof createRepo>;
