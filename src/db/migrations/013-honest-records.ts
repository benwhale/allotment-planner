import type { Migration } from '.';

/**
 * For `about` and `failedWhy` on a planting and `about` on a line of the ledger, optional, so no
 * stored row changes.
 */
export const honestRecords: Migration = { version: 13, stores: {} };
