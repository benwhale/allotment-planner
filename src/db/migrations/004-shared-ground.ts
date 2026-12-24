import type { Migration } from '.';

/** For `Planting.hostId` and `Planting.support`. Both are optional, so no stored row changes. */
export const sharedGround: Migration = { version: 4, stores: {} };
