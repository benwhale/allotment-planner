import type { Migration } from '.';

/** `Planting.pinned` arrived. It is optional, so no stored row changes. */
export const pinnedDates: Migration = { version: 2, stores: {} };
