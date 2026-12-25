/** The other beds that a crop could go in, and what would have to make way for it. */
import type { Suits } from '../grow-list/beds';
import type { Bed, ISODate } from '../types';
import type { Arrangement, Arranger, Entry } from './arrange';
import { type Board, type Places, placeIn, placesIn } from './board';
import { type Judgement, judged } from './judge';
import { maskFor, type Place } from './parts';
import { type Found, partsFor, placeFor, withOne } from './search';

/** A bed for a crop, and what would make way for it there. */
export interface Move extends Judgement {
  bed: Bed;
  /**
   * Good when nothing speaks against it and nothing else has to move. Poor when it had better not go
   * there, when there is no room for it, or when another crop would lose its place.
   */
  suits: Suits;
  /** Null when there is no room, even if all that can move does. */
  place: Place | null;
  /** The day on which it would go in. */
  from: ISODate | null;
  /** The crops that make way, with their new places. Null for one that would lose its own. */
  moved: Places;
}

type Weighed = Move & { points: number };

/** Moving another crop for it counts for about as much as a small thing against a bed. */
const MOVED = 10;

const SUITS: readonly Suits[] = ['good', 'possible', 'poor'];

/** Every other bed that a crop can go in, the best first. */
export function movesFor(board: Board, crop: number): Move[] {
  const { sites, stored, now, canGoIn } = board;
  const rest = without(now, [crop]);
  return sites
    .flatMap((_, site) => {
      if (site === stored.get(crop)?.site || !canGoIn(crop, site)) return [];
      return moveInto(board, crop, site, rest) ?? makeRoom(board, crop, site, rest);
    })
    .sort((a, b) => SUITS.indexOf(a.suits) - SUITS.indexOf(b.suits) || b.points - a.points)
    .map(({ points: _, ...move }) => move);
}

/** With all the others as they are. Null when there is no room for that. */
function moveInto(board: Board, crop: number, site: number, rest: Arrangement): Weighed | null {
  const arranger = board.arrangerFor((n) => n === crop, { chosen: crop });
  const inThis = (n: number, at: number) => (at === site ? board.sizeOf(n, at) : null);
  const found = placeFor(arranger, rest, crop, inThis);
  return found && weigh(board, { arranger, beds: withOne(rest, found), found, out: [] });
}

/** In the part of the bed where the fewest others lose by making way. */
function makeRoom(board: Board, crop: number, site: number, rest: Arrangement): Weighed {
  const { sites, stored, arrangerFor, sizeOf } = board;
  const size = sizeOf(crop, site);
  const there = rest[site] ?? [];
  const parts = size === null ? [] : partsFor({ sites }, site, there, size);
  const ways = parts.flatMap((part): Weighed[] => {
    const mask = maskFor(part);
    const isInTheWay = (entry: Entry) =>
      Boolean(maskFor(entry.part) & mask) && !stored.get(entry.crop)?.isLocked;
    const out = there.filter(isInTheWay).map((entry) => entry.crop);
    const isFree = (n: number) => n === crop || out.includes(n);
    const arranger = arrangerFor(isFree, { chosen: crop });
    const found = { site, entry: { crop, part } };
    const first = withOne(without(rest, out), found);
    if (out.length === 0 || !arranger.settle(site, first[site] ?? [])) return [];
    const beds = out.reduce<Arrangement>((so, n) => {
      const next = placeFor(arranger, so, n, sizeOf);
      return next ? withOne(so, next) : so;
    }, first);
    return [weigh(board, { arranger, beds, found, out })];
  });
  const [best] = ways.sort((a, b) => b.points - a.points);
  if (best) return best;
  const nothing = { ...judged([]), place: null, from: null, moved: new Map() };
  return { ...nothing, bed: bedAt(board, site), suits: 'poor', points: -Infinity };
}

/** What the whole plot gains by it, and what is to be said about the crop in its new bed. */
function weigh(
  board: Board,
  {
    arranger,
    beds,
    found: { site, entry },
    out,
  }: {
    arranger: Arranger;
    beds: Arrangement;
    found: Pick<Found, 'site' | 'entry'>;
    /** They were taken out for it, and some may be back in the same place by now. */
    out: readonly number[];
  },
): Weighed {
  const { plans, stored, worthOf } = board;
  const isBack = (crop: number) => {
    const was = stored.get(crop);
    const { from, to } = was?.part ?? {};
    return beds.some((entries, at) =>
      entries.some(
        (e) => e.crop === crop && at === was?.site && e.part.from === from && e.part.to === to,
      ),
    );
  };
  const moved = out.filter((crop) => !isBack(crop));
  const lost = moved.filter((crop) => !beds.flat().some((e) => e.crop === crop));
  const settled = arranger.settle(site, beds[site] ?? [])?.settled;
  const own = settled?.find(({ crop }) => crop === entry.crop);
  const judgement = judged(own?.terms ?? []);
  const isPoor = lost.length > 0 || judgement.cons.some(({ level }) => level === 'avoid');
  const isPossible = moved.length > 0 || judgement.cons.length > 0;
  const before = plans.reduce((sum, { points }) => sum + points, 0);
  const after = beds.reduce((sum, e, at) => sum + (arranger.settle(at, e)?.points ?? 0), 0);
  const worth = lost.reduce((sum, crop) => sum + worthOf(crop), 0);
  return {
    ...judgement,
    bed: bedAt(board, site),
    suits: isPoor ? 'poor' : isPossible ? 'possible' : 'good',
    place: placeIn(board, site, entry.part),
    from: own?.chance.from ?? null,
    moved: placesIn(board, beds, moved),
    points: after - before - MOVED * moved.length - worth,
  };
}

const bedAt = ({ sites }: Board, site: number): Bed => (sites[site] as Board['sites'][number]).bed;

const without = (beds: Arrangement, crops: readonly number[]): Arrangement =>
  beds.map((entries) => entries.filter(({ crop }) => !crops.includes(crop)));
