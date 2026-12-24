import { buildCatalogue } from '@/data/crops';
import { db, type RecordOf, type RecordTable, readLayout } from '@/db';
import { shared } from '@/services/water/live';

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

/** Everything that jobs come from, read in one go, so that no half of a change ever shows. */
const readRecords = () =>
  db.transaction('r', [db.plots, db.areas, db.beds, db.trees, db.structures, ...logs], async () => {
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
export const useRecords = shared(readRecords);
