import type { Migration } from '.';

/** For `household` on the plot and `plants` on the grow list, optional, so no stored row changes. */
export const plantNumbers: Migration = { version: 11, stores: {} };
