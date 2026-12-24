import type { Migration } from '.';

/**
 * For the fields added since version 1: those of harvest forecasts and the seed box, and
 * `Planting.pinned`. All are optional, so no stored row changes.
 */
export const pinnedDates: Migration = { version: 2, stores: {} };
