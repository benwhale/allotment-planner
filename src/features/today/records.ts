import { buildCatalogue } from '@/data/crops';
import { db, layoutTables, type RecordOf, type RecordTable, readLayout, shared } from '@/db';

const logs = [
  'plantings',
  'harvests',
  'amendments',
  'rainReadings',
  'customTasks',
  'taskStates',
  'customCrops',
  'customVarieties',
] as const satisfies RecordTable[];

const recordsUsed = [...layoutTables, ...logs] as const;

/** Everything that jobs come from. */
const readRecords = () =>
  db.transaction('r', recordsUsed, async () => {
    const live = async <T extends (typeof logs)[number]>(table: T) =>
      (await db.table<RecordOf<T>, string>(table).toArray()).filter((r) => r.deletedAt === null);
    const layout = await readLayout();
    return {
      plot: layout?.plot ?? null,
      areas: layout?.areas ?? [],
      beds: layout?.beds ?? [],
      trees: layout?.trees ?? [],
      plantings: await live('plantings'),
      harvests: await live('harvests'),
      amendments: await live('amendments'),
      rainReadings: await live('rainReadings'),
      customTasks: await live('customTasks'),
      taskStates: await live('taskStates'),
      library: buildCatalogue(await live('customCrops'), await live('customVarieties')),
    };
  });

export type Records = Awaited<ReturnType<typeof readRecords>>;

/** Undefined while loading. Follows every change. */
export const useRecords = shared(recordsUsed, readRecords);
