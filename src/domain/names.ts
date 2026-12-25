/** What to call a thing on the plot, whether or not it was given a name. */
import type { Area, Bed, Structure, Tree } from './types';

const areaWords: Record<Area['kind'], string> = {
  path: 'Path',
  grass: 'Grass',
  hedge: 'Hedge',
  fence: 'Fence',
  pond: 'Pond',
  other: 'Area',
};

/** Only an area can be without a name. */
export const nameOf = (record: Bed | Tree | Structure | Area): string =>
  record.name ?? areaWords[(record as Area).kind];
