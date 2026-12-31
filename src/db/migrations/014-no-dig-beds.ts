import type { Migration } from '.';

/** For `noDig` on a bed, optional, so no stored row changes. */
export const noDigBeds: Migration = { version: 14, stores: {} };
