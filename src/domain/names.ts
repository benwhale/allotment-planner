/** What to call a thing on the plot, whether or not it was given a name. */
import type { Area, Bed, Structure, Tree } from './types';

export const areaWords: Record<Area['kind'], string> = {
  path: 'Path',
  grass: 'Grass',
  hedge: 'Hedge',
  fence: 'Fence',
  pond: 'Pond',
  other: 'Area',
};

export const structureWords: Record<Structure['kind'], string> = {
  shed: 'Shed',
  greenhouse: 'Greenhouse',
  polytunnel: 'Polytunnel',
  coldframe: 'Cold frame',
  compost: 'Compost bay',
  waterbutt: 'Water butt',
  tap: 'Tap',
  fruitcage: 'Fruit cage',
  bench: 'Bench',
  gate: 'Gate',
  stump: 'Tree stump',
  other: 'Something else',
};

/** Only an area can be without a name. */
export const nameOf = (record: Bed | Tree | Structure | Area): string =>
  record.name ?? areaWords[(record as Area).kind];
