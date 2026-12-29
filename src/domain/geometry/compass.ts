/** Directions on the plot, in the words of a compass. */
import { normaliseDeg } from './shapes';

const points = [
  'north',
  'north-east',
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
] as const;

/** The nearest of eight points of the compass. 0 is north and 90 is east. */
export const compassPoint = (heading: number): string =>
  points[Math.round(normaliseDeg(heading) / 45) % 8] as string;

interface Named {
  id: string;
  name: string;
  x: number;
  y: number;
}

/**
 * Which of several things with one name each of them is, by its id: 'to the north' of the others.
 * Nothing for a thing whose name is its own, or that shares its direction with another.
 */
export function whichOf(things: readonly Named[], northBearingDeg: number): Map<string, string> {
  const byName = new Map<string, Named[]>();
  for (const thing of things) byName.set(thing.name, [...(byName.get(thing.name) ?? []), thing]);
  const which = new Map<string, string>();
  for (const alike of byName.values()) {
    if (alike.length < 2) continue;
    const middle = (of: 'x' | 'y') => alike.reduce((sum, one) => sum + one[of], 0) / alike.length;
    const [x, y] = [middle('x'), middle('y')];
    const told = alike.map((one) => {
      if (one.x === x && one.y === y) return null;
      const fromTop = (Math.atan2(one.x - x, y - one.y) * 180) / Math.PI;
      return compassPoint(fromTop - northBearingDeg);
    });
    alike.forEach(({ id }, i) => {
      const point = told[i];
      if (point && told.indexOf(point) === told.lastIndexOf(point))
        which.set(id, `to the ${point}`);
    });
  }
  return which;
}

/** The same things with names that tell them apart: 'Plum tree to the west'. For showing only. */
export function toldApart<T extends Named>(things: readonly T[], northBearingDeg: number): T[] {
  const which = whichOf(things, northBearingDeg);
  return things.map((thing) => {
    const where = which.get(thing.id);
    return where ? { ...thing, name: `${thing.name} ${where}` } : thing;
  });
}
