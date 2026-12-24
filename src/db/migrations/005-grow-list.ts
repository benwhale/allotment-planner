import type { Migration } from '.';

/** The grow list: crops that the owner wants to grow, with or without a bed. */
export const growList: Migration = {
  version: 5,
  stores: { growItems: 'id, plotId, cropId, seasonYear, updatedAt' },
};
