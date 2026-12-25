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

/** "Bed 9" is a "Bed" with a 9 after it, and "B1" a "B" with a 1. */
function parted(name: string): { words: string; number: string } {
  const number = /\d*$/.exec(name)?.[0] ?? '';
  return { words: name.slice(0, name.length - number.length), number };
}

const isAlike = (a: string, b: string): boolean =>
  a.trimEnd().toLowerCase() === b.trimEnd().toLowerCase();

/**
 * The next name in a row: "Bed 10" after Bed 9, "B4" after B3, and "Shed 2" after Shed. The name
 * itself when nothing is called that yet, with or without a number.
 */
export function nextName(name: string, taken: readonly string[]): string {
  const { words, number } = parted(name);
  const numbers = taken
    .map(parted)
    .filter((other) => isAlike(other.words, words))
    .map((other) => Number(other.number || 1));
  if (numbers.length === 0) return name;
  return `${number ? words : `${name} `}${Math.max(...numbers) + 1}`;
}
