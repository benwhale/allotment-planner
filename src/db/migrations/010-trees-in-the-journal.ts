import type { Migration } from '.';

/** For `treeId` on a note and on a logged problem, optional, so no stored row changes. */
export const treesInTheJournal: Migration = { version: 10, stores: {} };
