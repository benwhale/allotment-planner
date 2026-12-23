/** The database: which tables exist, how they are indexed, and the row type of each. */
import Dexie, { type EntityTable, type Table } from 'dexie';
import type { z } from 'zod';
import {
  AmendmentSchema,
  AreaSchema,
  BedSchema,
  type ClimateStats,
  CustomCropSchema,
  CustomTaskSchema,
  CustomVarietySchema,
  HarvestSchema,
  NoteSchema,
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
  customCrops: CustomCropSchema,
  customVarieties: CustomVarietySchema,
  seedPackets: SeedPacketSchema,
  wateringEvents: WateringEventSchema,
  soilChecks: SoilCheckSchema,
  rainReadings: RainReadingSchema,
  amendments: AmendmentSchema,
  harvests: HarvestSchema,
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
}

export interface EditHistoryEntry {
  id: number;
  at: number;
  label: string;
  /** Lets a screen undo its own edits only, for example 'layout' for the map editor. */
  scope: string;
  undone: boolean;
  before: HistoryRow[];
  after: HistoryRow[];
}

export interface StoredSetting {
  key: string;
  value: unknown;
}

export type AllotmentDb = Dexie & { [T in RecordTable]: Table<RecordOf<T>, string> } & {
  weatherDays: EntityTable<WeatherDay, 'key'>;
  climateStats: EntityTable<ClimateStats, 'key'>;
  settings: EntityTable<StoredSetting, 'key'>;
  editHistory: EntityTable<EditHistoryEntry, 'id'>;
};

export const schemaVersion = migrations.at(-1)?.version ?? 0;

export function databaseName(namespace = ''): string {
  return namespace ? `allotment-${namespace}` : 'allotment';
}

export function createDb(name: string, steps: readonly Migration[] = migrations): AllotmentDb {
  const db = new Dexie(name);
  for (const { version, stores, upgradeRow } of steps) {
    const declared = db.version(version).stores(stores);
    if (upgradeRow) {
      declared.upgrade(async (tx) => {
        for (const table of recordTables) {
          if (!db.tables.some((t) => t.name === table)) continue;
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
