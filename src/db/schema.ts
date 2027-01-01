/** The database: which tables exist, how they are indexed, and the row type of each. */
import Dexie, { type EntityTable, type Table } from 'dexie';
import type { z } from 'zod';
import type { Lost, SyncedRow } from '../domain/sync';
import {
  AmendmentSchema,
  AreaSchema,
  BedSchema,
  type ClimateStats,
  ColdReadingSchema,
  CustomCropSchema,
  CustomTaskSchema,
  CustomVarietySchema,
  GrowItemSchema,
  HarvestSchema,
  NoteSchema,
  ObservationSchema,
  PhotoSchema,
  PlantingSchema,
  PlotSchema,
  ProblemLogSchema,
  RainReadingSchema,
  SeedPacketSchema,
  SoilCheckSchema,
  StructureSchema,
  TaskStateSchema,
  TreeSchema,
  WateringEventSchema,
  type WeatherDay,
} from '../domain/types';
import { type Migration, migrations } from './migrations';

/** Tables of the user's own records. They are undoable, exported and (later) synced. */
export const recordSchemas = {
  plots: PlotSchema,
  beds: BedSchema,
  areas: AreaSchema,
  trees: TreeSchema,
  structures: StructureSchema,
  plantings: PlantingSchema,
  growItems: GrowItemSchema,
  customCrops: CustomCropSchema,
  customVarieties: CustomVarietySchema,
  seedPackets: SeedPacketSchema,
  wateringEvents: WateringEventSchema,
  soilChecks: SoilCheckSchema,
  rainReadings: RainReadingSchema,
  coldReadings: ColdReadingSchema,
  amendments: AmendmentSchema,
  harvests: HarvestSchema,
  observations: ObservationSchema,
  problemLogs: ProblemLogSchema,
  notes: NoteSchema,
  photos: PhotoSchema,
  taskStates: TaskStateSchema,
  customTasks: CustomTaskSchema,
} as const;

export type RecordTable = keyof typeof recordSchemas;
export type RecordOf<T extends RecordTable> = z.infer<(typeof recordSchemas)[T]>;
export const recordTables = Object.keys(recordSchemas) as RecordTable[];

/** One changed row in the undo history. `row` is null where the row did not exist (or was deleted). */
export interface HistoryRow {
  table: RecordTable;
  id: string;
  row: unknown;
  /** For a crop: how far the corner that its region is measured from has moved since the step. */
  shifted?: { x: number; y: number };
}

export interface EditHistoryEntry {
  id: number;
  at: number;
  label: string;
  /** Lets a screen undo its own edits only, for example 'layout' for the map editor. */
  scope: string;
  /** Null while in effect. Undone steps count up, so that redo starts with the latest one. */
  undoneSeq: number | null;
  /** The crops that the step changed itself. Others in it only followed a change to their bed. */
  touched?: string[];
  before: HistoryRow[];
  after: HistoryRow[];
}

export interface StoredSetting {
  key: string;
  value: unknown;
}

/** A record as this device and the sync service last had it in common. */
export interface SyncBase {
  /** `${table}:${id}` */
  key: string;
  /** The service's number for that version, which a change to it has to name. */
  seq: number;
  /** The schema version that `row` was stored with. */
  version: number;
  row: SyncedRow;
  /** The version that is being sent instead, until the service's answer has come. */
  sent?: SyncedRow;
}

/** What one device wrote and another replaced, so that the owner can put it back. */
export interface SyncClash extends Lost {
  id: number;
  at: number;
  table: RecordTable;
  rowId: string;
}

export type AllotmentDb = Dexie & { [T in RecordTable]: Table<RecordOf<T>, string> } & {
  weatherDays: EntityTable<WeatherDay, 'key'>;
  climateStats: EntityTable<ClimateStats, 'key'>;
  settings: EntityTable<StoredSetting, 'key'>;
  editHistory: EntityTable<EditHistoryEntry, 'id'>;
  syncBase: EntityTable<SyncBase, 'key'>;
  syncClashes: EntityTable<SyncClash, 'id'>;
};

export const schemaVersion = migrations.at(-1)?.version ?? 0;

export function databaseName(namespace = ''): string {
  return namespace ? `allotment-${namespace}` : 'allotment';
}

export function createDb(name: string, steps: readonly Migration[] = migrations): AllotmentDb {
  const db = new Dexie(name);
  // A device may skip versions, so each step sees only the tables that exist by then.
  const known = new Set<string>();
  for (const { version, stores, upgradeRow } of steps) {
    for (const [name, indexes] of Object.entries(stores)) {
      if (indexes === null) known.delete(name);
      else known.add(name);
    }
    const present = recordTables.filter((t) => known.has(t));
    const declared = db.version(version).stores(stores);
    if (upgradeRow) {
      declared.upgrade(async (tx) => {
        for (const table of present) {
          await tx
            .table(table)
            .toCollection()
            .modify((row, ref) => {
              ref.value = upgradeRow(table, row);
            });
        }
        // Undo history holds rows in the old shape.
        await tx.table('editHistory').clear();
      });
    }
  }
  return db as AllotmentDb;
}
