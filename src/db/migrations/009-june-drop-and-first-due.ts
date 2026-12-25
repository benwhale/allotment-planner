import type { Migration } from '.';

/** For `june-drop` as a milestone and `firstDue` on a job, both optional, so no stored row changes. */
export const juneDropAndFirstDue: Migration = { version: 9, stores: {} };
