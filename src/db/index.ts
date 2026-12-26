/** The app's one database and repository. Tests make their own with `createDb` and `createRepo`. */
import { isDemoHost } from '../env';
import { createRepo } from './repo';
import { createDb, databaseName } from './schema';

export const db = createDb(databaseName(import.meta.env.VITE_DB_NAMESPACE));
export const repo = createRepo(db, {
  locationInMemoryOnly: isDemoHost(globalThis.location?.hostname ?? ''),
});

export { useCatalogue } from './catalogue';
export * from './export';
export * from './hooks';
export { shared } from './live';
export { refileVarieties } from './refile';
export type { NewRecord, RecordPatch, Repo, TransactionResult, Tx, UndoResult } from './repo';
export * from './schema';
export { correctGuesses, plotDefaults, seedIfEmpty } from './seed';
