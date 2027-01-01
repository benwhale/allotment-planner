/**
 * The database's side of sync: which records the other devices have not seen, and how theirs come
 * in (docs/03-architecture.md §8). What travels, and how, is up to `services/sync`.
 */

import { wasOverBefore } from '../domain/beds';
import { cornerShift, translate, type Vec } from '../domain/geometry';
import {
  changedFields,
  isLater,
  isSameVersion,
  mergeRow,
  restoreLost,
  type SyncedRow,
  withFields,
} from '../domain/sync';
import type { Bed, Harvest, Photo, Planting, Shape } from '../domain/types';
import { type Migration, migrations } from './migrations';
import type { Tx } from './repo';
import {
  type AllotmentDb,
  type RecordTable,
  recordSchemas,
  recordTables,
  type SyncBase,
  type SyncClash,
} from './schema';

/** One version of one record, on its way to or from the other devices. */
export interface SyncRecord {
  table: RecordTable;
  row: SyncedRow;
  /** The service's number for this version, or for the one that it replaces. 0 = none yet. */
  seq: number;
}

/** Another device wrote this with a newer version of the app. */
export class NewerVersionError extends Error {
  override name = 'NewerVersionError';
}

/** Photos are files, and travel separately. */
export const syncedTables: RecordTable[] = recordTables.filter((t) => t !== 'photos');

/** Of these there is one for each of something, however many devices wrote it down. */
const ONE_FOR_EACH: Partial<Record<RecordTable, (row: SyncedRow) => string>> = {
  taskStates: (row) => String(row.taskKey),
  rainReadings: (row) => `${row.plotId} ${row.date}`,
  coldReadings: (row) => `${row.plotId} ${row.date}`,
};

const CLASH_LIMIT = 100;
/** Deleting a bed deletes its crops right after it, by the same clock. */
const CASCADE_MS = 5000;

const latest = migrations.at(-1)?.version ?? 0;
const keyOf = (table: RecordTable, id: string) => `${table}:${id}`;
type LiveRow = SyncedRow & { deletedAt: null };
const isLive = (row: SyncedRow | undefined): row is LiveRow => row?.deletedAt === null;
const asPlanting = (row: SyncedRow) => row as unknown as Planting;
/** Whether a crop was deleted because its bed was. */
function wentWithBed(crop: SyncedRow, bed: SyncedRow): boolean {
  if (crop.deletedAt === null || bed.deletedAt === null) return false;
  return crop.deletedAt >= bed.deletedAt && crop.deletedAt - bed.deletedAt < CASCADE_MS;
}
const shapeOf = (row: SyncedRow | undefined) => (row as unknown as Bed | undefined)?.shape;

function upgraded(
  table: RecordTable,
  row: SyncedRow,
  version: number,
  steps: readonly Migration[],
): SyncedRow {
  return steps
    .filter((s) => s.version > version)
    .reduce<Record<string, unknown>>((r, s) => s.upgradeRow?.(table, r) ?? r, row) as SyncedRow;
}

/** Checks a record that another device wrote, perhaps with an older version of the app. */
export function readSynced(
  table: string,
  row: unknown,
  version: number,
  steps: readonly Migration[] = migrations,
): SyncedRow {
  if (version > (steps.at(-1)?.version ?? 0)) throw new NewerVersionError();
  const known = syncedTables.find((t) => t === table);
  if (!known) throw new Error(`Unknown table "${table}"`);
  return recordSchemas[known].parse(upgraded(known, row as SyncedRow, version, steps)) as SyncedRow;
}

/** The same for a photo, which comes as a file of its own. */
export function readSyncedPhoto(row: unknown, version: number): Photo {
  if (version > latest) throw new NewerVersionError();
  return recordSchemas.photos.parse(upgraded('photos', row as SyncedRow, version, migrations));
}

/** The part of the repository's unit of work that is needed here. */
interface Work {
  write(table: RecordTable, previous: SyncedRow | undefined, next: SyncedRow): Promise<void>;
  refreshBedSurface(bedId: string): Promise<void>;
  refitRestored(planting: Planting): Promise<void>;
  refreshLastHarvest(previous?: Harvest, next?: Harvest): Promise<void>;
  remeasureHistory(bedId: string, by: Vec): Promise<void>;
}

interface Parts {
  db: AllotmentDb;
  atomic: <R>(fn: () => Promise<R>) => Promise<R>;
  unitOfWork: () => Work;
  transaction: (label: string, fn: (tx: Tx) => Promise<unknown>) => Promise<unknown>;
  endWelcome: () => Promise<void>;
  now: () => number;
}

export function createSyncStore(parts: Parts) {
  const { db, atomic, unitOfWork, transaction, endWelcome, now } = parts;
  const rows = (table: RecordTable) => db.table<SyncedRow, string>(table);

  async function basesOf(keys: string[]): Promise<Map<string, SyncBase>> {
    const found = await db.syncBase.bulkGet(keys);
    return new Map(
      found.flatMap((base) => {
        if (!base) return [];
        const table = base.key.slice(0, base.key.indexOf(':')) as RecordTable;
        const row = upgraded(table, base.row, base.version, migrations);
        return [[base.key, { ...base, row }] as const];
      }),
    );
  }

  const toBase = ({ table, row, seq }: SyncRecord): SyncBase => ({
    key: keyOf(table, row.id),
    seq,
    version: latest,
    row,
  });

  /** Records that this device changed and the others have not seen, places before what is in them. */
  async function pending(): Promise<SyncRecord[]> {
    return db.transaction('r', [...syncedTables, 'syncBase'], async () => {
      const bases = new Map((await db.syncBase.toArray()).map((b) => [b.key, b]));
      const found: SyncRecord[] = [];
      for (const table of syncedTables) {
        for (const row of await rows(table).orderBy('id').toArray()) {
          const base = bases.get(keyOf(table, row.id));
          if (base && base.seq > 0 && isSameVersion(base.row, row)) continue;
          found.push({ table, row, seq: base?.seq ?? 0 });
        }
      }
      return found;
    });
  }

  /**
   * Called before these go to the service. Its answer can get lost, and then a version of our own
   * comes back as news: it must not count as a change by another device, which would beat an undo.
   * A first version is kept with number 0, which the service gives to none.
   */
  async function sending(records: readonly SyncRecord[]): Promise<void> {
    await db.transaction('rw', db.syncBase, async () => {
      const bases = await db.syncBase.bulkGet(records.map((r) => keyOf(r.table, r.row.id)));
      await db.syncBase.bulkPut(
        records.map((record, i) => ({ ...(bases[i] ?? toBase(record)), sent: record.row })),
      );
    });
  }

  /** The service has these versions now, each under its new number. */
  async function shared(records: readonly SyncRecord[]): Promise<void> {
    await db.syncBase.bulkPut(records.map(toBase));
  }

  /** Takes in what other devices changed. All of it goes in, or nothing does. */
  async function receive(records: readonly SyncRecord[]): Promise<void> {
    if (records.length === 0) return;
    await atomic(async () => {
      // What this device sent itself comes back too.
      const bases = await basesOf(records.map((r) => keyOf(r.table, r.row.id)));
      const incoming = records.filter((r) => bases.get(keyOf(r.table, r.row.id))?.seq !== r.seq);
      if (incoming.length === 0) return;
      for (const { table, row } of incoming) {
        const base = bases.get(keyOf(table, row.id));
        // Another device can have made a change of its own at the very same time.
        const isOurs =
          base?.sent && isSameVersion(base.sent, row) && changedFields(base.sent, row).length === 0;
        if (isOurs) bases.set(base.key, { ...base, row });
        else if (base?.seq === 0) bases.delete(base.key);
      }
      const work = unitOfWork();
      const at = now();
      const news = new Map(incoming.map((r) => [keyOf(r.table, r.row.id), r]));
      const clashes: Omit<SyncClash, 'id'>[] = [];

      /** Writes a row, as a change of its own when it is not what the others have already. */
      const put = async (
        table: RecordTable,
        previous: SyncedRow | undefined,
        next: SyncedRow,
        theirs?: SyncedRow,
      ) => {
        const isSame = (a: SyncedRow, b: SyncedRow) => changedFields(a, b).length === 0;
        if (theirs && isSame(next, theirs)) {
          const isThere = previous && isSameVersion(previous, theirs) && isSame(previous, theirs);
          if (!isThere) await work.write(table, previous, theirs);
          return;
        }
        // Mine stands, and counts as a change to theirs because its version differs.
        const isMine = previous && isSame(next, previous);
        if (isMine && !(theirs && isSameVersion(previous, theirs))) return;
        const versions = [previous, theirs].filter((r) => r !== undefined);
        await work.write(table, previous, {
          ...next,
          updatedAt: Math.max(...versions.map((r) => r.updatedAt)),
          rev: Math.max(...versions.map((r) => r.rev)) + 1,
        });
      };

      const merge = (
        table: RecordTable,
        base: SyncedRow | undefined,
        mine: SyncedRow | undefined,
        theirs: SyncedRow,
      ): SyncedRow => {
        const isValid = (row: SyncedRow) => recordSchemas[table].safeParse(row).success;
        const { row, lost } = mergeRow(table, base, mine, theirs, isValid);
        if (lost) clashes.push({ ...lost, table, rowId: row.id, at });
        return row;
      };

      // Beds come first, because crops are measured from the corner of theirs.
      const shapes = { base: new Map<string, Shape>(), mine: new Map<string, Shape>() };
      const theirShapes = new Map<string, Shape>();
      const beds = new Map<string, SyncedRow>();
      /** Beds that one side deleted, its crops with them, but that the other's later change keeps. */
      const goneThere = new Map<string, SyncedRow>();
      const goneHere = new Map<string, SyncedRow>();
      for (const { table, row: theirs } of incoming) {
        if (table !== 'beds') continue;
        const mine = await rows('beds').get(theirs.id);
        const base = bases.get(keyOf('beds', theirs.id))?.row;
        const merged = merge('beds', base, mine, theirs);
        for (const [map, row] of [
          [shapes.base, base],
          [shapes.mine, mine],
          [theirShapes, theirs],
        ] as const) {
          const shape = shapeOf(row);
          if (shape) map.set(theirs.id, shape);
        }
        beds.set(theirs.id, merged);
        if (isLive(merged) && !isLive(theirs)) goneThere.set(theirs.id, theirs);
        if (isLive(merged) && mine && !isLive(mine)) goneHere.set(theirs.id, mine);
        await put('beds', mine, merged, theirs);
      }

      /** A bed that is not in the news is as this device has it, and as the others last had it. */
      const loadBed = async (id: string) => {
        if (beds.has(id)) return;
        const mine = await rows('beds').get(id);
        if (!mine) return;
        beds.set(id, mine);
        const base = (await basesOf([keyOf('beds', id)])).get(keyOf('beds', id))?.row;
        const [own, common] = [shapeOf(mine), shapeOf(base)];
        if (own) shapes.mine.set(id, own);
        if (common) {
          shapes.base.set(id, common);
          theirShapes.set(id, common);
        }
      };

      const shiftOf = (bedId: string, from: Map<string, Shape>): Vec => {
        const [was, is] = [from.get(bedId), shapeOf(beds.get(bedId))];
        return was && is ? cornerShift(was, is) : { x: 0, y: 0 };
      };

      /** The crop where it stood, measured from the corner that its bed has now. */
      const measured = (row: SyncedRow, from: Map<string, Shape>): SyncedRow => {
        const { bedId, region } = asPlanting(row);
        if (!bedId || !region) return row;
        const by = shiftOf(bedId, from);
        return by.x === 0 && by.y === 0 ? row : { ...row, region: translate(region, by.x, by.y) };
      };

      /** A crop does not stay in a bed that is gone. It is left without one, for the owner to see. */
      const housed = (row: SyncedRow): SyncedRow => {
        const { bedId } = asPlanting(row);
        const bed = bedId ? beds.get(bedId) : undefined;
        if (!isLive(row) || !bed || isLive(bed)) return row;
        return withFields(row, ['bedId', 'region', 'hostId'], { bedId: null, needsConfirm: true });
      };

      /**
       * One device trimmed a crop to its smaller bed, because it had not heard from the other that the
       * crop had been cleared before. It gets its ground back.
       */
      const untrimmed = (row: SyncedRow, base: SyncedRow | undefined): SyncedRow => {
        if (!base || !isLive(row) || base.needsConfirm || !row.needsConfirm) return row;
        const [crop, before] = [asPlanting(row), asPlanting(base)];
        const bed = before.bedId ? beds.get(before.bedId) : undefined;
        if (!isLive(bed) || (crop.bedId !== null && crop.bedId !== before.bedId)) return row;
        const { bedId, region } = before;
        if (!wasOverBefore({ ...crop, bedId }, bed as unknown as Bed)) return row;
        return withFields(row, ['bedId', 'region', 'needsConfirm'], {
          bedId,
          ...(region && { region }),
        });
      };

      const toFit: string[] = [];
      for (const { table, row: theirs } of incoming) {
        if (table === 'beds') continue;
        const mine = await rows(table).get(theirs.id);
        const base = bases.get(keyOf(table, theirs.id))?.row;
        if (table !== 'plantings') {
          await put(table, mine, merge(table, base, mine, theirs), theirs);
          continue;
        }
        for (const row of [mine, base, theirs]) {
          const bedId = row && asPlanting(row).bedId;
          if (bedId) await loadBed(bedId);
        }
        const theirBed = goneThere.get(asPlanting(theirs).bedId ?? '');
        if (mine && isLive(mine) && theirBed && wentWithBed(theirs, theirBed)) {
          // It is back, with what they had changed before it went.
          const back = merge(
            'plantings',
            base && measured(base, shapes.base),
            measured(mine, shapes.mine),
            measured({ ...theirs, deletedAt: null }, theirShapes),
          );
          await put('plantings', mine, housed(back), theirs);
          toFit.push(mine.id);
          continue;
        }
        const myBed = goneHere.get((mine && asPlanting(mine).bedId) ?? '');
        if (mine && isLive(theirs) && myBed && wentWithBed(mine, myBed)) {
          // It is back here, with what this device had changed before it went. The deletion may have
          // been sent already, and then it is in the base as well.
          const back = merge(
            'plantings',
            base && measured({ ...base, deletedAt: null }, shapes.base),
            measured({ ...mine, deletedAt: null }, shapes.mine),
            measured(theirs, theirShapes),
          );
          await put('plantings', mine, housed(back), theirs);
          toFit.push(theirs.id);
          continue;
        }
        const common = base && measured(base, shapes.base);
        const merged = untrimmed(
          merge(
            'plantings',
            common,
            mine && measured(mine, shapes.mine),
            measured(theirs, theirShapes),
          ),
          common,
        );
        await put('plantings', mine, housed(merged), theirs);
        if (isLive(merged)) toFit.push(merged.id);
      }

      // Crops that are not in the news follow their bed all the same.
      for (const [bedId, bed] of beds) {
        const by = shiftOf(bedId, shapes.mine);
        const isShifted = by.x !== 0 || by.y !== 0;
        if (isShifted) await work.remeasureHistory(bedId, by);
        const myBed = goneHere.get(bedId);
        for (const crop of await rows('plantings').where('bedId').equals(bedId).toArray()) {
          if (news.has(keyOf('plantings', crop.id))) continue;
          if (!isLive(crop)) {
            if (!myBed || !wentWithBed(crop, myBed)) continue;
            await put('plantings', crop, measured({ ...crop, deletedAt: null }, shapes.mine));
            toFit.push(crop.id);
            continue;
          }
          const next = housed(measured(crop, shapes.mine));
          await put('plantings', crop, next);
          if (isShifted || !isLive(bed)) toFit.push(crop.id);
        }
      }
      for (const id of toFit) {
        const crop = await db.plantings.get(id);
        if (crop?.deletedAt === null) await work.refitRestored(crop);
      }

      await settle(work, incoming);
      await db.syncBase.bulkPut(incoming.map(toBase));
      if (clashes.length > 0) await db.syncClashes.bulkAdd(clashes as SyncClash[]);
      const surplus = (await db.syncClashes.count()) - CLASH_LIMIT;
      if (surplus > 0) await db.syncClashes.orderBy('id').limit(surplus).delete();
    });
  }

  /** What holds between records, after some of them came from elsewhere (§4.6). */
  async function settle(work: Work, records: readonly { table: RecordTable; row: SyncedRow }[]) {
    for (const [table, nameOf] of Object.entries(ONE_FOR_EACH) as [
      RecordTable,
      (row: SyncedRow) => string,
    ][]) {
      const names = new Set(records.flatMap((r) => (r.table === table ? nameOf(r.row) : [])));
      if (names.size === 0) continue;
      const kept = new Map<string, SyncedRow>();
      for (const row of await rows(table).toArray()) {
        const name = nameOf(row);
        if (!isLive(row) || !names.has(name)) continue;
        const other = kept.get(name);
        const [first, second] = !other || isLater(row, other) ? [row, other] : [other, row];
        kept.set(name, first);
        if (!second) continue;
        // The same on every device, so that they need not tell each other.
        const deletedAt = first.updatedAt;
        await work.write(table, second, { ...second, deletedAt, rev: second.rev + 1 });
      }
    }
    const beds = new Set<string>();
    for (const { table, row } of records) {
      if (table === 'beds') beds.add(row.id);
      if (table === 'amendments') beds.add(String(row.bedId));
      if (table === 'harvests' && isLive(row)) {
        await work.refreshLastHarvest(undefined, row as unknown as Harvest);
      }
    }
    for (const bedId of beds) await work.refreshBedSurface(bedId);
  }

  /** Makes this device a copy of the others. Its own records go, so the caller asks first. */
  async function adopt(records: readonly SyncRecord[]): Promise<void> {
    await atomic(async () => {
      for (const table of syncedTables) {
        await rows(table).clear();
        await rows(table).bulkPut(records.filter((r) => r.table === table).map((r) => r.row));
      }
      await forget();
      await db.editHistory.clear();
      await shared(records);
      await endWelcome();
    });
  }

  /** This device is no longer in step with any other. Its records stay. */
  async function forget(): Promise<void> {
    await db.syncBase.clear();
    await db.syncClashes.clear();
  }

  /**
   * A restored backup is for all devices, so what it does not have is deleted rather than missing.
   * Called before the records go. Null when this device is on its own.
   */
  async function beforeReplacing() {
    if (!(await db.settings.get('sync'))?.value) return null;
    const before = await Promise.all(syncedTables.map((table) => rows(table).toArray()));
    return {
      async deleteTheRest() {
        for (const [i, table] of syncedTables.entries()) {
          const there = new Set(await rows(table).toCollection().primaryKeys());
          const gone = (before[i] ?? []).filter((row) => !there.has(row.id));
          const at = now();
          await rows(table).bulkPut(
            gone.map((row) =>
              isLive(row) ? { ...row, deletedAt: at, updatedAt: at, rev: row.rev + 1 } : row,
            ),
          );
        }
      },
    };
  }

  /**
   * Puts back what a merge set aside. It can be undone, unless the thing itself was gone or the
   * place of a crop comes back: its bed may have changed since, or be gone.
   */
  async function putBack(clashId: number): Promise<void> {
    const clash = await db.syncClashes.get(clashId);
    if (!clash) return;
    const { table, rowId } = clash;
    const current = await rows(table).get(rowId);
    const isPlaced = table === 'plantings' && clash.keys.includes('region');
    if (isLive(current) && !isPlaced) {
      const next = restoreLost(current, clash);
      const changed = changedFields(current, next);
      // Said in any case, or the place that it had meanwhile would count as an earlier one.
      const keys =
        table === 'beds' && changed.includes('shape') ? [...changed, 'earlier'] : changed;
      const patch = Object.fromEntries(keys.map((k) => [k, next[k]]));
      await transaction('Put back', (tx) => tx.update(table, rowId, patch));
    } else if (current) {
      await atomic(async () => {
        const work = unitOfWork();
        const at = now();
        const revive = async (from: RecordTable, row: SyncedRow, next = row) => {
          const stamp = { deletedAt: null, updatedAt: at, rev: row.rev + 1 };
          await work.write(from, row, { ...next, ...stamp });
        };
        let next = restoreLost(current, clash);
        if (table === 'plantings') {
          const { bedId } = asPlanting(next);
          const bed = bedId ? await rows('beds').get(bedId) : undefined;
          if (bedId && !isLive(bed)) {
            const nowhere = { bedId: null, needsConfirm: true };
            next = withFields(next, ['bedId', 'region', 'hostId'], nowhere);
          }
        }
        await revive(table, current, next);
        if (table === 'beds') {
          for (const crop of await rows('plantings').where('bedId').equals(rowId).toArray()) {
            if (wentWithBed(crop, current)) await revive('plantings', crop);
          }
        }
        if (table === 'plantings') await work.refitRestored(asPlanting(next));
        await settle(work, [{ table, row: next }]);
      });
    }
    await db.syncClashes.delete(clashId);
  }

  return { pending, sending, shared, receive, adopt, forget, beforeReplacing, putBack };
}
