/** Why a crop has no place in the draft, and what there is to do about it. */
import type { Bed, Reason } from '../types';
import { type Board, needsCover } from './board';
import { isAvoided } from './fits';
import { judged } from './judge';
import { PARTS } from './parts';
import { placeFor } from './search';
import { AMOUNTS, type Amount, plantsAsked } from './sizes';
import type { Wanted } from './timing';

export type Why =
  /** There is room for it. It came onto the list, or lost its bed, after the others got theirs. */
  | 'untried'
  /** It is too late to start it in this season. */
  | 'late'
  /** It is grown under glass or in a tunnel, and there is no such bed. */
  | 'cover'
  /** No bed is large enough for even a few of them. */
  | 'small'
  /** Something speaks against every bed, such as the same family last year. */
  | 'avoid'
  /** The beds are full at the time that it needs one. */
  | 'room';

export interface Unplaced extends Wanted {
  why: Why;
  /** For `avoid`, what speaks against the beds, each thing once. For `room`, what it needs. */
  reasons: Reason[];
  /** The most of it that would find a place now, with all the others where they are. */
  fits: { amount: Amount; bed: Bed; plants: number | null } | null;
}

export function unplacedOf(board: Board, crop: number): Unplaced {
  const { sites, wanted, known, sizeOf, canGoIn } = board;
  const wish = wanted[crop] as Wanted;
  const say = (why: Why, reasons: Reason[] = []) => ({ ...wish, why, reasons, fits: null });

  const open = sites.map((_, site) => site).filter((site) => canGoIn(crop, site));
  if (open.length === 0) return say(needsCover(wish) ? 'cover' : 'room');
  const inTime = open.flatMap((site) => {
    const { best } = known.timing(crop, site);
    return best ? { site, best } : [];
  });
  if (inTime.length === 0) return say('late');
  const large = inTime.flatMap(({ site, best }) => {
    const size = sizeOf(crop, site);
    return size === null ? [] : { site, best, size };
  });
  const [first] = large;
  if (!first) return say('small');

  const against = large.map(({ site, size }) => {
    const ends = [
      { from: 0, to: size },
      { from: PARTS - size, to: PARTS },
    ].map((part) => known.termsAt(crop, site, part));
    return ends.every(isAvoided) ? judged(ends[0] ?? []).cons[0]?.reasons : undefined;
  });
  if (against.every((reasons) => reasons !== undefined)) return say('avoid', once(against.flat()));

  const { amount: asked = 'some' } = wish.item;
  const fits = whatFits(board, crop, asked);
  if (fits?.amount === asked) return { ...say('untried'), fits };
  const { from, until } = first.best;
  return { ...say('room', [{ kind: 'no-room', from, until }]), fits };
}

/** As much as was asked for, or the most below that. */
function whatFits(
  { now, sites, wanted, scale, arrangerFor, sizeOf }: Board,
  crop: number,
  asked: Amount,
): Unplaced['fits'] {
  const arranger = arrangerFor(() => false);
  for (const amount of AMOUNTS.slice(0, AMOUNTS.indexOf(asked) + 1).reverse()) {
    const found = placeFor(arranger, now, crop, (n, site) => sizeOf(n, site, amount));
    const bed = found && sites[found.site]?.bed;
    if (bed) {
      const plants = plantsAsked(wanted[crop] as Wanted, scale.household, amount);
      return { amount, bed, plants };
    }
  }
  return null;
}

const once = (reasons: readonly Reason[]): Reason[] => [
  ...new Map(reasons.map((reason) => [JSON.stringify(reason), reason])).values(),
];
