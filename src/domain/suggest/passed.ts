/** Why a crop of the draft is not in the bed that would suit it best: others have that one. */
import type { Bed, Crop } from '../types';
import type { Board } from './board';
import { isAvoided, sumOf } from './fits';
import { placeFor } from './search';
import { isTogether } from './timing';

/** A bed that is better for a crop by itself, and what has it at the time. */
export interface PassedOver {
  bed: Bed;
  crops: Crop[];
}

/** A bed has to be better by this much, about what manure does for a hungry crop. */
const CLEARLY = 25;

/** Null for one that is in its best bed, or in one about as good, or where its owner wants it. */
export function passedOver(board: Board, crop: number): PassedOver | null {
  const { stored, sites, known, now, plans, wanted, sizeOf, arrangerFor } = board;
  const own = stored.get(crop);
  if (!own || own.isLocked) return null;
  const least = sumOf(known.termsAt(crop, own.site, own.part)) + CLEARLY;
  const better = sites
    .flatMap((_, site) => {
      const size = site === own.site ? null : sizeOf(crop, site);
      if (size === null) return [];
      const terms = known.termsAt(crop, site, { from: 0, to: size });
      const points = sumOf(terms);
      return terms.length > 0 && !isAvoided(terms) && points >= least ? { site, points } : [];
    })
    .sort((a, b) => b.points - a.points);
  if (better.length === 0) return null;
  const arranger = arrangerFor((n) => n === crop);
  const rest = now.map((entries) => entries.filter((entry) => entry.crop !== crop));
  for (const { site } of better) {
    const { best } = known.timing(crop, site);
    // With room for it there, something else than the others decided.
    const inThis = (n: number, at: number) => (at === site ? sizeOf(n, at) : null);
    if (!best || placeFor(arranger, rest, crop, inThis)) continue;
    const there = [
      ...(plans[site]?.settled ?? []).map((one) => ({
        ...one.chance,
        crop: wanted[one.crop]?.crop,
      })),
      ...(sites[site]?.standing ?? []),
    ];
    const crops = there.flatMap((one) => (one.crop && isTogether(one, best) ? one.crop : []));
    const bed = sites[site]?.bed;
    if (bed && crops.length > 0) return { bed, crops: [...new Set(crops)] };
  }
  return null;
}
