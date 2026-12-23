import { initial } from './001-initial';

export interface Migration {
  /** 1, 2, 3 … in order, never reused and never edited after release. */
  version: number;
  /** Dexie index definitions for tables that are new or whose indexes change. */
  stores: Record<string, string | null>;
  /**
   * Turns one stored row into the new shape. It runs on the device's database and on backup files
   * made by older versions, so it must depend on nothing but its arguments.
   */
  upgradeRow?: (table: string, row: Record<string, unknown>) => Record<string, unknown>;
}

/** Only contract PRs add to this list, one at a time (docs/04-build-plan.md §2.2). */
export const migrations: readonly Migration[] = [initial];
