import type { Migration } from '.';

/**
 * For `butt.levelHour` on structures, and for the surface 'fabric'. One is optional and the other is one
 * more word in a list, so no stored row changes.
 */
export const levelHourAndFabric: Migration = { version: 6, stores: {} };
