import type { Migration } from '.';

/** For `photoIds` on a seed packet, optional, so no stored row changes. */
export const packetPhotos: Migration = { version: 15, stores: {} };
