import type { Migration } from '.';

/**
 * For `mustHave`, `leftOut` and `place` on the grow list. All of them are optional, so no stored row
 * changes.
 */
export const draftPlaces: Migration = { version: 8, stores: {} };
