import { initial } from './001-initial';
import { pinnedDates } from './002-pinned-dates';
import { locks } from './003-locks';
import { sharedGround } from './004-shared-ground';
import { growList } from './005-grow-list';
import { levelHourAndFabric } from './006-level-hour-and-fabric';
import { varietySeasons } from './007-variety-seasons';
import { draftPlaces } from './008-draft-places';
import { juneDropAndFirstDue } from './009-june-drop-and-first-due';
import { treesInTheJournal } from './010-trees-in-the-journal';
import { plantNumbers } from './011-plant-numbers';
import { sync } from './012-sync';
import { honestRecords } from './013-honest-records';
import { noDigBeds } from './014-no-dig-beds';
import { packetPhotos } from './015-packet-photos';
import { coldReadings } from './016-cold-readings';
import { earlierPlaces } from './017-earlier-places';
import { shiftedHarvests } from './018-shifted-harvests';

export interface Migration {
  /** 1, 2, 3 … in order, never reused and never edited after release. */
  version: number;
  /** Dexie index definitions for tables that are new or whose indexes change. */
  stores: Record<string, string | null>;
  /**
   * Turns one stored row into the new shape. It runs on the device's database and on backup files
   * made by older versions, so it must depend on nothing but its arguments.
   */
  upgradeRow?: (table: string, row: Record<string, unknown>) => Record<string, unknown>;
}

/**
 * Only contract PRs add to this list, one at a time (docs/04-build-plan.md §2.2). A new optional
 * field, or a new word in a list, needs a step too, though an empty one (`stores: {}`): an older app
 * then knows a backup that uses it for one from a newer version, instead of calling it damaged.
 */
export const migrations: readonly Migration[] = [
  initial,
  pinnedDates,
  locks,
  sharedGround,
  growList,
  levelHourAndFabric,
  varietySeasons,
  draftPlaces,
  juneDropAndFirstDue,
  treesInTheJournal,
  plantNumbers,
  sync,
  honestRecords,
  noDigBeds,
  packetPhotos,
  coldReadings,
  earlierPlaces,
  shiftedHarvests,
];
