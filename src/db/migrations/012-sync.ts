import type { Migration } from '.';

/**
 * For keeping devices in step. `syncBase` has each record as the devices last shared it, and
 * `syncClashes` what a merge set aside. Both belong to the device and are in no backup.
 */
export const sync: Migration = {
  version: 12,
  stores: { syncBase: 'key', syncClashes: '++id' },
};
