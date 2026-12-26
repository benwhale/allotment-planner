/**
 * The crop library. One file per crop in this folder, picked up automatically: adding a crop never
 * edits a shared list. Read crops through a `Catalogue`, so that the user's own crops and varieties
 * work everywhere the built-in ones do. In the app that is `useCatalogue()` from `@/db`.
 *
 * What the numbers mean:
 * - `quality: 'reviewed'` says the sowing and planting windows, spacing, time to harvest and harvest
 *   season were checked against the pages in `sources`. Where a source gives months, windows are
 *   converted to weeks from a last frost of 15 May and a first frost of 15 October, the dates that
 *   the sources' own calendars assume.
 * - A variety's own `harvestDates` come from growers' and nurseries' picking times where a source gives
 *   one, and otherwise place it early, middle or late in the crop's reviewed season.
 * - Water figures come from the FAO-56 table in docs/research/03 §2.5.
 * - `milestones` and `thermal` are our own estimates. Thermal time is worked out from the days to
 *   maturity at Central England's average temperatures for 1991 to 2020 (Met Office HadCET), so it
 *   says how much warmer or cooler than usual a season has been. What the user sees on their own
 *   plot always wins over both.
 * - The first method is the default.
 */
import type { Crop, CustomCrop, CustomVariety } from '../../domain/types';
import { buildCatalogue as build, type Catalogue } from './lib/catalogue';

const files = import.meta.glob<Crop>(['./*.ts', '!./index.ts'], { eager: true, import: 'default' });

/** By file name, for the test that checks each file is named after its crop. */
export const cropFiles: Readonly<Record<string, Crop>> = files;

export const builtInCrops: readonly Crop[] = Object.values(files);

/** The built-in library plus what the user added. */
export const buildCatalogue = (
  customCrops: readonly Pick<CustomCrop, 'crop'>[] = [],
  customVarieties: readonly Pick<CustomVariety, 'cropId' | 'variety'>[] = [],
): Catalogue => build(builtInCrops, customCrops, customVarieties);

/** Only the built-in library, for tests and for code that has no database. */
export const builtInCatalogue: Catalogue = buildCatalogue();

export { type Catalogue, withVariety } from './lib/catalogue';
export { refiled } from './lib/refiled';
export { asName, type CropMatch, searchCrops, varietyIn } from './lib/search';
