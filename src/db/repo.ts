/**
 * The only way to write to the database (docs/03-architecture.md §3 rule 4).
 *
 * Every change to the user's records happens in `repo.transaction(label, fn)`. It validates each
 * row, stamps sync metadata, keeps derived fields in step (§4.6) and records one undo step.
 */
import { v7 as uuidv7 } from 'uuid';
import { type ZodError, z } from 'zod';
import { earlierAfter, wasOverBefore } from '../domain/beds';
import { DEFAULT_TIME_ZONE, dateInZone } from '../domain/dates';
import {
  clipRegion,
  cornerShift,
  localBedShape,
  overlapFraction,
  refitRegion,
  translate,
  type Vec,
} from '../domain/geometry';
import { changedFields, isLasting, type SyncedRow, sameContent, TOGETHER } from '../domain/sync';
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
import { createSyncStore } from './sync';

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
  /** Which step it was, for whoever wants to tell more about it. */
  | { ok: true; label: string; historyId: number }
  | { ok: false; reason: 'nothing' | 'changed-since' };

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

type AnyRow = SyncedRow;

function withoutUndefined<T extends object>(row: T): T {
  return Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)) as T;
}

function sameRow(a: AnyRow | null, b: AnyRow | null): boolean {
  return a && b ? changedFields(a, b).length === 0 : a === b;
}

/** Whether a crop has the same ground in two states of it. */
function sameGround(a: Planting, b: Planting): boolean {
  return a.bedId === b.bedId && sameContent(a.region, b.region);
}

/** A crop that did not move, measured from a corner that did. */
function measuredFrom(crop: Planting, by: Vec): Planting {
  return crop.region ? { ...crop, region: translate(crop.region, by.x, by.y) } : crop;
}

/** One row of a step that is being taken back. Where the row was not there, its state is null. */
interface Change {
  table: RecordTable;
  id: string;
  /** How the step found it and left it. */
  found: unknown;
  left: unknown;
  /** Of `found`, see HistoryRow. */
  shifted: Vec | undefined;
}

interface Restored extends Change {
  /** What the database holds, deleted or not. */
  stored: AnyRow;
  /** How it is now, and how it will be. */
  was: unknown;
  is: unknown;
}

/** Whether a step holds a crop only because of its bed: it trimmed it, or added or deleted both. */
function isCarried(crop: Change, step: Change[], touched: readonly string[]): boolean {
  if (crop.table !== 'plantings') return false;
  const { found, left } = crop;
  if (found && left) return !touched.includes(crop.id);
  const bedId = ((found ?? left) as Planting | null)?.bedId;
  const bed = step.find((r) => r.table === 'beds' && r.id === bedId);
  return bed !== undefined && !found === !bed.found && !left === !bed.left;
}

/**
 * The crops that go back to where the step found them, in a bed with the outline that it had then.
 * They fit there as they did, so there is nothing to trim.
 */
function placedCrops(rows: Restored[]): Set<string> {
  const hasItsOutline = (bedId: string) =>
    rows.some(({ table, id, found, is }) => {
      if (table !== 'beds' || id !== bedId || !found || !is) return false;
      const [then, bed] = [found, is] as [Bed, Bed];
      return sameContent(localBedShape(then.shape), localBedShape(bed.shape));
    });
  const isPlaced = ({ table, left, shifted, was, is }: Restored) => {
    const [crop, now, then] = [is, was, left] as (Planting | null)[];
    if (table !== 'plantings' || !crop?.bedId || !hasItsOutline(crop.bedId)) return false;
    // The bed may have grown on one side and shrunk on the other, and look the same.
    if (shifted && (shifted.x !== 0 || shifted.y !== 0)) return false;
    return !now || !then || sameGround(now, then);
  };
  return new Set(rows.filter(isPlaced).map((r) => r.id));
}

export function createRepo(db: AllotmentDb, options: RepoOptions = {}) {
  // Looked up each time, so that it follows a clock that a test has set.
  const now = options.now ?? (() => Date.now());
  const memoryLocations = new Map<string, PlotLocation>();

  const allTables = () => [
    ...recordTables.map((t) => db.table(t)),
    db.table('editHistory'),
    db.table('settings'),
    db.syncBase,
    db.syncClashes,
  ];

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
    const { jpeg: _, ...rest } = row;
    return { table, id, row: rest };
  }

  const read = (table: RecordTable, id: string) => db.table<AnyRow, string>(table).get(id);

  /**
   * What a row becomes when a step is taken back, or undefined when that is no longer possible. The
   * fields that the step changed go back, and must still be as it left them. The others keep what
   * was done to them since, so taking back a move keeps the cover that was put on later.
   */
  function takeBack(
    table: RecordTable,
    stored: AnyRow,
    expected: AnyRow | null,
    target: AnyRow | null,
  ): AnyRow | null | undefined {
    const current = historyRow(table, stored.id, stored).row as AnyRow | null;
    // What the step added or deleted goes or comes back whole too.
    if (!current || !expected || !target || !isLasting(table)) {
      return sameRow(current, expected) ? target : undefined;
    }
    const changed = changedFields(expected, target);
    const groups = TOGETHER.filter((group) => group.some((k) => changed.includes(k)));
    const needed = new Set([...changed, ...groups.flat()]);
    // Someone having looked at it since is no reason to refuse.
    needed.delete('needsConfirm');
    if (changedFields(current, expected).some((k) => needed.has(k))) return undefined;
    const next = { ...stored, ...Object.fromEntries(changed.map((k) => [k, target[k]])) };
    return recordSchemas[table].safeParse(next).success ? next : undefined;
  }

  /**
   * One unit of work inside a Dexie transaction. It remembers every row it touches, before and
   * after, and holds the rules that keep rows consistent with each other (§4.6).
   */
  function unitOfWork() {
    const before = new Map<string, HistoryRow>();
    const after = new Map<string, HistoryRow>();
    const touched = new Set<string>();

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

    /** Remembers a row that the step leaves as it is, because undo has to know how it stood. */
    const keep = (table: RecordTable, row: AnyRow) => {
      const key = `${table}:${row.id}`;
      if (before.has(key)) return;
      before.set(key, historyRow(table, row.id, row));
      after.set(key, historyRow(table, row.id, row));
    };

    /** Undo has to know the outlines of the beds that a crop came to or left. */
    const keepBedsOf = async (...crops: Planting[]) => {
      for (const { bedId } of crops) {
        const bed = bedId ? await read('beds', bedId) : undefined;
        if (bed) keep('beds', bed);
      }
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

    const change = async (table: RecordTable, id: string, patch: object, isForBed = false) => {
      if (table === 'plantings' && !isForBed) touched.add(id);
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
     * The corner that a bed's crops are measured from has moved, and the crops have not. The rows
     * in the undo history are measured from the same corner, so their numbers change as well.
     */
    const remeasureHistory = async (bedId: string, by: Vec) => {
      const isInBed = ({ table, row }: HistoryRow) =>
        table === 'plantings' && (row as Planting | null)?.bedId === bedId;
      const remeasured = (r: HistoryRow): HistoryRow => {
        if (!isInBed(r)) return r;
        const { x, y } = r.shifted ?? { x: 0, y: 0 };
        const shifted = { x: x + by.x, y: y + by.y };
        return { ...r, row: measuredFrom(r.row as Planting, by), shifted };
      };
      const steps = (await db.editHistory.toArray()).filter((s) =>
        [...s.before, ...s.after].some(isInBed),
      );
      await db.editHistory.bulkPut(
        steps.map((s) => ({
          ...s,
          before: s.before.map(remeasured),
          after: s.after.map(remeasured),
        })),
      );
    };

    /**
     * Crops stay where they stand on the plot when their bed grows or shrinks around them. They are
     * trimmed to a bed that lost ground under them, and flagged for the user to check. One that
     * lost all its ground becomes unplaced. Undo passes the crops that it has `placed` itself: they
     * are measured from the new corner already.
     */
    const refitPlantings = async (bed: Bed, previous: Bed, placed?: Set<string>) => {
      const [was, is] = [localBedShape(previous.shape), localBedShape(bed.shape)];
      if (sameContent(was, is)) return;
      const by = cornerShift(previous.shape, bed.shape);
      const isShifted = by.x !== 0 || by.y !== 0;
      const oldGround = translate(was, by.x, by.y);
      for (const crop of await db.plantings.where('bedId').equals(bed.id).toArray()) {
        if (crop.deletedAt !== null || !crop.region || placed?.has(crop.id)) continue;
        const standing = translate(crop.region, by.x, by.y);
        // One from before the bed changed keeps the ground that it had then.
        const region = wasOverBefore(crop, bed) ? standing : refitRegion(standing, oldGround, is);
        if (region === null) {
          const nowhere = { bedId: null, region: undefined, needsConfirm: true };
          await change('plantings', crop.id, nowhere, true);
        } else if (region !== standing) {
          await change('plantings', crop.id, { region, needsConfirm: true }, true);
        } else if (isShifted) {
          await change('plantings', crop.id, { region }, true);
        } else {
          keep('plantings', crop);
        }
      }
      if (isShifted) await remeasureHistory(bed.id, by);
    };

    /** The patch for a bed, with where it was until today when the patch moves or resizes it. */
    const withEarlier = async (id: string, patch: RecordPatch<'beds'>) => {
      const bed = (await live('beds', id)) as unknown as Bed;
      if (!patch.shape || 'earlier' in patch || sameContent(patch.shape, bed.shape)) return patch;
      const plot = (await read('plots', bed.plotId)) as Plot | undefined;
      const zone = (plot && withLocation(plot).location?.timezone) ?? DEFAULT_TIME_ZONE;
      const today = dateInZone(now(), zone);
      const isNew = dateInZone(bed.createdAt, zone) >= today;
      return { ...patch, earlier: earlierAfter(bed, patch.shape, today, isNew) };
    };

    /** Somebody said since when a bed is where it is, so other crops may be from before that. */
    const refitEarlier = async (bed: Bed, previous: Bed) => {
      if (sameContent(bed.earlier, previous.earlier)) return;
      for (const crop of await db.plantings.where('bedId').equals(bed.id).toArray()) {
        const hasChanged = wasOverBefore(crop, previous) && !wasOverBefore(crop, bed);
        if (crop.deletedAt === null && hasChanged) await refitRestored(crop, true);
      }
    };

    /** A crop that was not cleared before its bed changed after all is on the bed as it is now. */
    const refitReturned = async (crop: Planting, previous: Planting) => {
      const bed = crop.bedId ? await db.beds.get(crop.bedId) : undefined;
      if (!bed || !wasOverBefore(previous, bed) || wasOverBefore(crop, bed)) return;
      await refitRestored(crop);
    };

    /** A planting that undo brings back may find its bed smaller than it was. */
    const refitRestored = async (planting: Planting, isForBed = false) => {
      const bed = planting.bedId ? await db.beds.get(planting.bedId) : undefined;
      if (!bed || !planting.region || wasOverBefore(planting, bed)) return;
      const ground = localBedShape(bed.shape);
      // Regions may overhang a bed that is not a rectangle, so only a real loss counts.
      if (overlapFraction(planting.region, ground, 40) > 0.5 && ground.type !== 'rect') return;
      const region = clipRegion(planting.region, ground);
      if (region === planting.region) return;
      await change(
        'plantings',
        planting.id,
        {
          ...(region ? { region } : { region: undefined, bedId: null }),
          needsConfirm: true,
        },
        isForBed,
      );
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

    /** Both sides of every row in the step, or null when nothing is different from before. */
    const changes = () => {
      const isChanged = [...before].some(
        ([key, { row }]) => !sameRow(row as AnyRow | null, after.get(key)?.row as AnyRow | null),
      );
      return isChanged
        ? { touched: [...touched], before: [...before.values()], after: [...after.values()] }
        : null;
    };

    return {
      changes,
      live,
      write,
      keep,
      keepBedsOf,
      insert,
      change,
      erase,
      logBedSurface,
      refreshBedSurface,
      refitPlantings,
      refitRestored,
      refitEarlier,
      refitReturned,
      withEarlier,
      refreshLastHarvest,
      remeasureHistory,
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

  async function getSetting<K extends SettingKey>(key: K): Promise<Settings[K]> {
    const stored = await db.settings.get(key);
    const parsed = SettingsSchema.shape[key].safeParse(stored?.value);
    return (parsed.success ? parsed.data : defaultSettings[key]) as Settings[K];
  }

  async function setSetting<K extends SettingKey>(key: K, value: Settings[K]): Promise<void> {
    await db.settings.put({ key, value: SettingsSchema.shape[key].parse(value) });
  }

  /**
   * From here on the plot is somebody's, and the welcome never offers another layout in its place.
   * It is written down with the first thing that they enter, because the history, which could tell
   * as well, is cleared by a restored backup and by some updates.
   */
  async function endWelcome(): Promise<void> {
    const checklist = await getSetting('onboardingChecklist');
    if (checklist.welcome !== false) return;
    await setSetting('onboardingChecklist', { ...checklist, welcome: true });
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
          if (table === 'plantings') await work.keepBedsOf(row as unknown as Planting);
          if (table === 'amendments') {
            await work.refreshBedSurface((row as unknown as Amendment).bedId);
          }
          if (table === 'harvests') {
            await work.refreshLastHarvest(undefined, row as unknown as Harvest);
          }
          return row as never;
        },
        async update(table, id, patch) {
          const full =
            table === 'beds' ? await work.withEarlier(id, patch as RecordPatch<'beds'>) : patch;
          const { previous, row } = await work.change(table, id, full);
          if (table === 'beds') {
            const [bed, old] = [row, previous] as unknown as [Bed, Bed];
            await work.logBedSurface(bed, old);
            await work.refitPlantings(bed, old);
            await work.refitEarlier(bed, old);
          }
          if (table === 'plantings') {
            const [crop, old] = [row, previous] as unknown as [Planting, Planting];
            if (!sameGround(crop, old)) await work.keepBedsOf(old, crop);
            await work.refitReturned(crop, old);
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
          if (table === 'plantings') await work.keepBedsOf(previous as unknown as Planting);
          if (table === 'amendments') {
            await work.refreshBedSurface((previous as unknown as Amendment).bedId);
          }
          if (table === 'harvests') {
            await work.refreshLastHarvest(previous as unknown as Harvest, undefined);
          }
        },
      };

      const result = await fn(tx);
      const changes = work.changes();
      if (!undoable || !changes) return { result, historyId: null };

      // A new change makes the undone steps of the same scope unreachable.
      const inScope = db.editHistory.where('scope').equals(scope);
      await inScope.filter((e) => e.undoneSeq !== null).delete();
      const historyId = await db.editHistory.add({
        at: now(),
        label,
        scope,
        undoneSeq: null,
        ...changes,
      });
      const surplus = (await db.editHistory.count()) - HISTORY_LIMIT;
      if (surplus > 0) await db.editHistory.orderBy('id').limit(surplus).delete();
      await endWelcome();
      return { result, historyId };
    });
  }

  /**
   * Takes one step from `from` to `to`, then applies the same rules as any other write. Returns
   * both sides including rows that the rules changed, so that the step can be walked in the other
   * direction; or null, with nothing written, when it no longer fits.
   */
  async function restore(
    from: HistoryRow[],
    to: HistoryRow[],
    touched: readonly string[],
  ): Promise<{ from: HistoryRow[]; to: HistoryRow[] } | null> {
    const changes = from.map(({ table, id, row: left }, i): Change => {
      return { table, id, left, found: to[i]?.row ?? null, shifted: to[i]?.shifted };
    });
    const rows: Restored[] = [];
    for (const change of changes) {
      const { table, id, found, left } = change;
      const stored = await read(table, id);
      if (!stored) return null;
      const is = takeBack(table, stored, left as AnyRow | null, found as AnyRow | null);
      if (is !== undefined) {
        rows.push({ ...change, stored, was: stored.deletedAt === null ? stored : null, is });
        continue;
      }
      // A crop that changed only along with its bed, and has changed again since, does not keep the
      // bed from going back. It is treated as the other crops there are.
      if (!isCarried(change, changes, touched)) return null;
    }

    const inStep = new Map(rows.map((r) => [`${r.table}:${r.id}`, r.is]));
    for (const { table, id, is } of rows) {
      // Taking back a new bed must not strand crops that were planted in it afterwards…
      if (table === 'beds' && is === null) {
        const planted = await db.plantings.where('bedId').equals(id).toArray();
        if (planted.some((p) => p.deletedAt === null && !inStep.has(`plantings:${p.id}`))) {
          return null;
        }
      }
      // …and a planting must not come back in a bed that has gone since.
      if (table === 'plantings' && is !== null) {
        const { bedId } = is as Planting;
        if (!bedId) continue;
        const key = `beds:${bedId}`;
        const bed = (inStep.has(key) ? inStep.get(key) : await read('beds', bedId)) as Bed | null;
        if (!bed || bed.deletedAt !== null) return null;
      }
    }

    const hasNewGround = ({ table, was, is }: Restored) =>
      table === 'plantings' && is && !(was && sameGround(was as Planting, is as Planting));
    const placed = placedCrops(rows);
    const measured = new Set([...placed, ...rows.filter(hasNewGround).map((r) => r.id)]);
    const work = unitOfWork();
    for (const { table, stored, was, is } of rows) {
      const row = is as AnyRow | null;
      if (sameRow(was as AnyRow | null, row)) {
        work.keep(table, stored);
        continue;
      }
      const stamp = { updatedAt: now(), rev: stored.rev + 1 };
      await work.write(
        table,
        stored,
        row === null
          ? { ...stored, ...stamp, deletedAt: stamp.updatedAt }
          : {
              ...row,
              ...(table === 'photos' ? { jpeg: stored.jpeg } : {}),
              ...(table === 'plots'
                ? { location: memoryLocations.get(row.id) ?? row.location }
                : {}),
              ...stamp,
            },
      );
    }

    const bedsToRefresh = new Set<string>();
    for (const row of rows) {
      const { table, id, was, is } = row;
      if (table === 'amendments') {
        for (const line of [was, is]) if (line) bedsToRefresh.add((line as Amendment).bedId);
      }
      if (table === 'beds' && !sameRow(was as AnyRow | null, is as AnyRow | null)) {
        bedsToRefresh.add(id);
        if (was && is) await work.refitPlantings(is as Bed, was as Bed, measured);
      }
      // The bed of a crop that gets earlier ground back may have changed meanwhile.
      if (hasNewGround(row) && !placed.has(id)) await work.refitRestored(is as Planting);
      if (table === 'plantings' && was && is) {
        const crop = await db.plantings.get(id);
        if (crop) await work.refitReturned(crop, was as Planting);
      }
      if (table === 'harvests') {
        await work.refreshLastHarvest(
          (was as Harvest | null) ?? undefined,
          (is as Harvest | null) ?? undefined,
        );
      }
    }
    for (const bedId of bedsToRefresh) await work.refreshBedSurface(bedId);
    const done = work.changes();
    return { from: done?.before ?? from, to: done?.after ?? to };
  }

  async function step(entry: EditHistoryEntry | undefined, undo: boolean): Promise<UndoResult> {
    if (!entry || (entry.undoneSeq !== null) === undo) return { ok: false, reason: 'nothing' };
    const { before, after } = entry;
    // A step from before this was kept may have changed any of them itself.
    const touched = entry.touched ?? before.map((row) => row.id);
    const done = undo
      ? await restore(after, before, touched)
      : await restore(before, after, touched);
    if (!done) return { ok: false, reason: 'changed-since' };
    const latest = await db.editHistory.toArray();
    await db.editHistory.update(entry.id, {
      undoneSeq: undo ? Math.max(0, ...latest.map((e) => e.undoneSeq ?? 0)) + 1 : null,
      before: undo ? done.to : done.from,
      after: undo ? done.from : done.to,
    });
    return { ok: true, label: entry.label, historyId: entry.id };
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

  const sync = createSyncStore({ db, atomic, unitOfWork, transaction, endWelcome, now });

  return {
    transaction,
    withLocation,
    /** What `services/sync` reads and writes. It leaves no undo steps. */
    sync,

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
     * button). Refuses with 'changed-since' when what the step changed has changed again. A scope
     * then drops that step, so that pressing undo again reaches the one before it.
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
        const synced = mode === 'replace' ? await sync.beforeReplacing() : null;
        await writeBackup(db, contents, mode, (table, row) =>
          table === 'plots' ? keepLocationOut(row as AnyRow) : row,
        );
        // The other devices have to hear that what is not in the file is gone.
        await synced?.deleteTheRest();
        // Beds and ledger lines merge separately, so they may disagree until this runs.
        if (mode === 'merge') await settleLedger();
        await endWelcome();
      });
    },

    // ── Settings and caches: no history, no sync ───────────────────────────────

    getSetting,
    setSetting,
    async putWeatherDays(days: WeatherDay[]): Promise<void> {
      await db.weatherDays.bulkPut(days.map((d) => withoutUndefined(WeatherDaySchema.parse(d))));
    },
    async putClimateStats(stats: ClimateStats): Promise<void> {
      await db.climateStats.put(withoutUndefined(ClimateStatsSchema.parse(stats)));
    },
  };
}

export type Repo = ReturnType<typeof createRepo>;
