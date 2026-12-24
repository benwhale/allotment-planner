import type { Migration } from '.';

/** For `Planting.hostId`. It is optional, so no stored row changes. */
export const sharedGround: Migration = { version: 4, stores: {} };
