import type { Migration } from '.';

/** For `locked` on areas, trees and structures. It is optional, so no stored row changes. */
export const locks: Migration = { version: 3, stores: {} };
