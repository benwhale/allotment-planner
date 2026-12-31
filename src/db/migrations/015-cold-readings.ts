import type { Migration } from '.';

/** What the owner reads from a max-min thermometer on the plot. */
export const coldReadings: Migration = {
  version: 15,
  stores: { coldReadings: 'id, plotId, date, updatedAt' },
};
