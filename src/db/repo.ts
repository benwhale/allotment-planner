/**
 * The only way to write to the database (docs/03-architecture.md §3 rule 4).
 *
 * Every change to the user's records happens in `repo.transaction(label, fn)`. It validates each
 * row, stamps sync metadata, keeps derived fields in step (§4.6) and records one undo step.
 */
import { v7 as uuidv7 } from 'uuid';
import { type ZodError, z } from 'zod';
import { DEFAULT_TIME_ZONE, dateInZone } from '../domain/dates';
import {
  clipRegion,
  cornerShift,
  localBedShape,
  overlapFraction,
  refitRegion,
  translate,
} from '../domain/geometry';
import {
  type Amendment,
  type Bed,
  type ClimateStats,
  ClimateStatsSchema,
  defaultSettings,
  type Harvest,
  type New,
  type Planting,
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

  function historyRow(table: RecordTable, id: string, row: AnyRow | undefined): HistoryRow {
    if (!row || row.deletedAt !== null) return { table, id, row: null };
    // Photo files never change, so the history keeps only the record around them.
    if (table !== 'photos') return { table, id, row };
    const { blob: _, ...rest } = row;
    return { table, id, row: rest };
  }

  const read = (table: RecordTable, id: string) => db.table<AnyRow, string>(table).get(id);

  /**
   * One unit of work inside a Dexie transaction. It remembers every row it touches, before and
   * after, and holds the rules that keep rows consistent with each other (§4.6).
   */
  function unitOfWork() {
    const before = new Map<string, HistoryRow>();
    const after = new Map<string, HistoryRow>();

    const live = async (table: RecordTable, id: string) => {
      const row = await read(table, id);
      if (!row || row.deletedAt !== null) throw new Error(`No live row ${id} in "${table}"`);
      return row;
    };

    /** Writes a row as given, remembering what was there for undo. */
    const write = async (table: RecordTable, previous: AnyRow | undefined, next: AnyRow) => {
      const row = withoutUndefined(table === 'plots' ? keepLocationOut(next) : next);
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
      const { createdAt, deletedAt, rev } = previous;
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
      await write(table, previous, {
        ...previous,
        deletedAt: at,
        updatedAt: at,
        rev: previous.rev + 1,
      });
      return previous;
    };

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

    /** The ledger sets the bed's current cover and mulch, from its latest lines up to today. */
    const refreshBedSurface = async (bedId: string) => {
      const bed = (await read('beds', bedId)) as Bed | undefined;
      if (!bed || bed.deletedAt !== null) return;
      const today = await todayAt(bed.plotId);
      const ledger = (await db.amendments.where('bedId').equals(bedId).toArray())
        .filter((a) => a.deletedAt === null && a.date <= today)
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) || a.createdAt - b.createdAt || a.id.localeCompare(b.id),
        );
      const covering = ledger.findLast((a) => a.kind === 'covered' || a.kind === 'uncovered');
      const mulching = ledger.findLast((a) => a.kind === 'mulch' || a.kind === 'mulch-removed');
      const cover = (covering?.kind === 'covered' && covering.cover) || 'open';
      const mulch = (mulching?.kind === 'mulch' && mulching.mulch) || 'none';
      if (cover !== bed.cover || mulch !== bed.mulch) await change('beds', bedId, { cover, mulch });
    };

    /**
     * Crops stay where they stand on the plot when their bed grows or shrinks around them. They are
     * trimmed to a bed that lost ground under them, and flagged for the user to check. One that
     * lost all its ground becomes unplaced.
     */
    const refitPlantings = async (bed: Bed, previous: Bed, except?: Set<string>) => {
      const [was, is] = [localBedShape(previous.shape), localBedShape(bed.shape)];
      if (sameContent(was, is)) return;
      const { x, y } = cornerShift(previous.shape, bed.shape);
      const oldGround = translate(was, x, y);
      for (const planting of await db.plantings.where('bedId').equals(bed.id).toArray()) {
        if (planting.deletedAt !== null || !planting.region) continue;
        if (except?.has(`plantings:${planting.id}`)) continue;
        const standing = translate(planting.region, x, y);
        const region = refitRegion(standing, oldGround, is);
        const isTrimmed = region !== standing;
        if (!isTrimmed && x === 0 && y === 0) continue;
        await change('plantings', planting.id, {
          ...(region ? { region } : { region: undefined, bedId: null }),
          ...(isTrimmed ? { needsConfirm: true } : {}),
        });
      }
    };

    /** A planting that undo brings back may find its bed smaller than it was. */
    const refitRestored = async (planting: Planting) => {
      const bed = planting.bedId ? await db.beds.get(planting.bedId) : undefined;
      if (!bed || !planting.region) return;
      const ground = localBedShape(bed.shape);
      // Regions may overhang a bed that is not a rectangle, so only a real loss counts.
      if (overlapFraction(planting.region, ground, 40) > 0.5 && ground.type !== 'rect') return;
      const region = clipRegion(planting.region, ground);
      if (region === planting.region) return;
      await change('plantings', planting.id, {
        ...(region ? { region } : { region: undefined, bedId: null }),
        needsConfirm: true,
      });
    };

    /** "That was the last of it" on a harvest is also the planting's actual last harvest. */
    const refreshLastHarvest = async (previous?: Harvest, next?: Harvest) => {
      for (const id of new Set([previous?.plantingId, next?.plantingId])) {
        const planting = id ? await db.plantings.get(id) : undefined;
        if (!planting || planting.deletedAt !== null) continue;
        const finals = (await db.harvests.where('plantingId').equals(planting.id).toArray())
          .filter((h) => h.deletedAt === null && h.final)
          .map((h) => h.date)
          .sort();
        const { lastHarvest, ...actual } = planting.actual;
        const withdrawn = previous?.final && previous.date === lastHarvest;
        const date = finals.at(-1) ?? (withdrawn ? undefined : lastHarvest);
        if (date === lastHarvest) continue;
        await change('plantings', planting.id, {
          actual: date ? { ...actual, lastHarvest: date } : actual,
        });
      }
    };

    return {
      before,
      after,
      live,
      write,
      insert,
      change,
      erase,
      logBedSurface,
      refreshBedSurface,
      refitPlantings,
      refitRestored,
      refreshLastHarvest,
    };
  }

  /** Runs a Dexie transaction, and forgets in-memory locations it set if it fails. */
  async function atomic<R>(fn: () => Promise<R>): Promise<R> {
    const saved = [...memoryLocations];
    try {
      return await db.transaction('rw', allTables(), fn);
    } catch (e) {
      memoryLocations.clear();
      for (const [id, location] of saved) memoryLocations.set(id, location);
      throw e;
    }
  }

  async function transaction<R>(
    label: string,
    fn: (tx: Tx) => Promise<R> | R,
    { scope = 'general', undoable = true }: TransactionOptions = {},
  ): Promise<TransactionResult<R>> {
    return atomic(async () => {
      const work = unitOfWork();

      const tx: Tx = {
        async get(table, id) {
          const row = await read(table, id);
          if (!row || row.deletedAt !== null) return undefined;
          return (table === 'plots' ? withLocation(row as unknown as Plot) : row) as never;
        },
        async add(table, data) {
          const row = await work.insert(table, data);
          if (table === 'beds') {
            await work.logBedSurface(row as unknown as Bed, { cover: 'open', mulch: 'none' });
          }
          if (table === 'amendments') {
            await work.refreshBedSurface((row as unknown as Amendment).bedId);
          }
          if (table === 'harvests') {
            await work.refreshLastHarvest(undefined, row as unknown as Harvest);
          }
          return row as never;
        },
        async update(table, id, patch) {
          const { previous, row } = await work.change(table, id, patch);
          if (table === 'beds') {
            const [bed, old] = [row, previous] as unknown as [Bed, Bed];
            await work.logBedSurface(bed, old);
            await work.refitPlantings(bed, old);
          }
          if (table === 'amendments') {
            const [line, old] = [row, previous] as unknown as [Amendment, Amendment];
            for (const bedId of new Set([old.bedId, line.bedId])) {
              await work.refreshBedSurface(bedId);
            }
          }
          if (table === 'harvests') {
            await work.refreshLastHarvest(
              previous as unknown as Harvest,
              row as unknown as Harvest,
            );
          }
          return row as never;
        },
        async remove(table, id) {
          const previous = await work.erase(table, id);
          if (table === 'beds') {
            for (const planting of await db.plantings.where('bedId').equals(id).toArray()) {
              if (planting.deletedAt === null) await work.erase('plantings', planting.id);
            }
          }
          if (table === 'amendments') {
            await work.refreshBedSurface((previous as unknown as Amendment).bedId);
          }
          if (table === 'harvests') {
            await work.refreshLastHarvest(previous as unknown as Harvest, undefined);
          }
        },
      };

      const result = await fn(tx);
      if (!undoable || work.after.size === 0) return { result, historyId: null };

      // A new change makes the undone steps of the same scope unreachable.
      const inScope = db.editHistory.where('scope').equals(scope);
      await inScope.filter((e) => e.undoneSeq !== null).delete();
      const historyId = await db.editHistory.add({
        at: now(),
        label,
        scope,
        undoneSeq: null,
        before: [...work.before.values()],
        after: [...work.after.values()],
      });
      const surplus = (await db.editHistory.count()) - HISTORY_LIMIT;
      if (surplus > 0) await db.editHistory.orderBy('id').limit(surplus).delete();
      return { result, historyId };
    });
  }

  /**
   * Puts `target` back where the database still holds `expected`, then applies the same rules as
   * any other write. Returns both sides including rows that the rules changed, so that the step can
   * be walked in the other direction; or null, with nothing written, when it no longer fits.
   */
  async function restore(
    expected: HistoryRow[],
    target: HistoryRow[],
  ): Promise<{ expected: HistoryRow[]; target: HistoryRow[] } | null> {
    const content = (row: unknown) => {
      if (row === null) return null;
      const { updatedAt: _u, rev: _r, ...rest } = row as AnyRow;
      return rest;
    };
    const current = await Promise.all(expected.map((e) => read(e.table, e.id)));
    const unchanged = expected.every((e, i) =>
      sameContent(content(historyRow(e.table, e.id, current[i]).row), content(e.row)),
    );
    if (!unchanged) return null;

    const inStep = new Map(target.map((t) => [`${t.table}:${t.id}`, t.row]));
    for (const t of target) {
      // Taking back a new bed must not strand crops that were planted in it afterwards…
      if (t.table === 'beds' && t.row === null) {
        const planted = await db.plantings.where('bedId').equals(t.id).toArray();
        if (planted.some((p) => p.deletedAt === null && !inStep.has(`plantings:${p.id}`))) {
          return null;
        }
      }
      // …and a planting must not come back in a bed that has gone since.
      if (t.table === 'plantings' && t.row !== null) {
        const { bedId } = t.row as Planting;
        if (!bedId) continue;
        const key = `beds:${bedId}`;
        const bed = inStep.has(key) ? inStep.get(key) : await read('beds', bedId);
        if (!bed || (bed as AnyRow).deletedAt !== null) return null;
      }
    }

    const work = unitOfWork();
    for (const [i, t] of target.entries()) {
      const row = current[i];
      if (!row) return null;
      const stamp = { updatedAt: now(), rev: row.rev + 1 };
      await work.write(
        t.table,
        row,
        t.row === null
          ? { ...row, ...stamp, deletedAt: stamp.updatedAt }
          : {
              ...(t.row as AnyRow),
              ...(t.table === 'photos' ? { blob: row.blob } : {}),
              ...(t.table === 'plots'
                ? { location: memoryLocations.get(t.id) ?? (t.row as AnyRow).location }
                : {}),
              ...stamp,
            },
      );
    }

    const bedsToRefresh = new Set<string>();
    for (const [i, t] of target.entries()) {
      const [was, is] = [expected[i]?.row, t.row];
      if (t.table === 'amendments') {
        for (const line of [was, is]) if (line) bedsToRefresh.add((line as Amendment).bedId);
      }
      if (t.table === 'beds') {
        bedsToRefresh.add(t.id);
        if (was && is) await work.refitPlantings(is as Bed, was as Bed, new Set(inStep.keys()));
      }
      // A planting that comes back to a bed may find it changed, unless the bed came back with it.
      if (t.table === 'plantings' && is) {
        const { bedId } = is as Planting;
        const moved = (was as Planting | null)?.bedId !== bedId;
        if (moved && !inStep.has(`beds:${bedId}`)) await work.refitRestored(is as Planting);
      }
      if (t.table === 'harvests') {
        await work.refreshLastHarvest(
          (was as Harvest | null) ?? undefined,
          (is as Harvest | null) ?? undefined,
        );
      }
    }
    for (const bedId of bedsToRefresh) await work.refreshBedSurface(bedId);
    return { expected: [...work.before.values()], target: [...work.after.values()] };
  }

  async function step(entry: EditHistoryEntry | undefined, undo: boolean): Promise<UndoResult> {
    if (!entry || (entry.undoneSeq !== null) === undo) return { ok: false, reason: 'nothing' };
    const done = undo
      ? await restore(entry.after, entry.before)
      : await restore(entry.before, entry.after);
    if (!done) return { ok: false, reason: 'changed-since' };
    const latest = await db.editHistory.toArray();
    await db.editHistory.update(entry.id, {
      undoneSeq: undo ? Math.max(0, ...latest.map((e) => e.undoneSeq ?? 0)) + 1 : null,
      before: undo ? done.target : done.expected,
      after: undo ? done.expected : done.target,
    });
    return { ok: true, label: entry.label };
  }

  async function dropIfStale(entry: EditHistoryEntry | undefined, result: UndoResult) {
    if (entry && !result.ok && result.reason === 'changed-since') {
      await db.editHistory.delete(entry.id);
    }
    return result;
  }

  async function settleLedger(): Promise<void> {
    await atomic(async () => {
      const work = unitOfWork();
      const beds = new Set((await db.amendments.toArray()).map((a) => a.bedId));
      for (const bedId of beds) await work.refreshBedSurface(bedId);
    });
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
     * button). Refuses with 'changed-since' when a later change touched the same rows. A scope then
     * drops that step, so that pressing undo again reaches the one before it.
     */
    async undo(target: { historyId: number } | { scope: string }): Promise<UndoResult> {
      return atomic(async () => {
        if ('historyId' in target) return step(await db.editHistory.get(target.historyId), true);
        const entry = await db.editHistory
          .where('scope')
          .equals(target.scope)
          .filter((e) => e.undoneSeq === null)
          .last();
        return dropIfStale(entry, await step(entry, true));
      });
    },

    /** Puts back the step that was undone most recently in a scope. */
    async redo({ scope }: { scope: string }): Promise<UndoResult> {
      return atomic(async () => {
        const undone = await db.editHistory
          .where('scope')
          .equals(scope)
          .filter((e) => e.undoneSeq !== null)
          .sortBy('undoneSeq');
        return dropIfStale(undone.at(-1), await step(undone.at(-1), false));
      });
    },

    /**
     * Brings each bed's current cover and mulch in line with its ledger. Run when the app opens,
     * because a line dated in the future takes effect when its day comes.
     */
    settleLedger,

    /** Writes a backup that `readBackup` has checked. Clears the undo history. */
    async importBackup(contents: BackupContents, mode: 'replace' | 'merge'): Promise<void> {
      await atomic(async () => {
        if (mode === 'replace') memoryLocations.clear();
        await writeBackup(db, contents, mode, (table, row) =>
          table === 'plots' ? keepLocationOut(row as AnyRow) : row,
        );
        // Beds and ledger lines merge separately, so they may disagree until this runs.
        if (mode === 'merge') await settleLedger();
      });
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
      await db.climateStats.put(withoutUndefined(ClimateStatsSchema.parse(stats)));
    },
  };
}

export type Repo = ReturnType<typeof createRepo>;
