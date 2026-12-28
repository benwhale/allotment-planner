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

interface Others {
  /** All that stays where it is. */
  rest: Arrangement;
  /** What grew among the crop, and goes wherever it does best. */
  guests: readonly number[];
}

/** Moving another crop for it counts for about as much as a small thing against a bed. */
const MOVED = 10;

const SUITS: readonly Suits[] = ['good', 'possible', 'poor'];

/** Every other bed that a crop can go in, the best first. */
export function movesFor(board: Board, crop: number): Move[] {
  const { sites, stored, now, canGoIn, plans } = board;
  // What grows among it needs another place as well.
  const guests = plans.flatMap(({ settled }) =>
    settled.flatMap(({ crop: guest, among }) =>
      among && 'chance' in among.host && among.host.crop === crop && !stored.get(guest)?.isLocked
        ? guest
        : [],
    ),
  );
  const rest = without(now, [crop, ...guests]);
  return sites
    .flatMap((_, site) => {
      if (site === stored.get(crop)?.site || !canGoIn(crop, site)) return [];
      const ways = { rest, guests };
      return moveInto(board, crop, site, ways) ?? makeRoom(board, crop, site, ways);
    })
    .sort((a, b) => SUITS.indexOf(a.suits) - SUITS.indexOf(b.suits) || b.points - a.points)
    .map(({ points: _, ...move }) => move);
}

/** With all the others as they are. Null when there is no room for that. */
function moveInto(
  board: Board,
  crop: number,
  site: number,
  { rest, guests }: Others,
): Weighed | null {
  const isFree = (n: number) => n === crop || guests.includes(n);
  const arranger = board.arrangerFor(isFree, { chosen: crop });
  const inThis = (n: number, at: number) => (at === site ? board.sizeOf(n, at) : null);
  const found = placeFor(arranger, rest, crop, inThis);
  if (!found) return null;
  const beds = withAll(board, arranger, withOne(rest, found), guests);
  return weigh(board, { arranger, beds, found, out: guests });
}

/** Each of these in the best place that is left. */
const withAll = (
  { sizeOf }: Board,
  arranger: Arranger,
  beds: Arrangement,
  crops: readonly number[],
): Arrangement =>
  crops.reduce((so, n) => {
    const next = placeFor(arranger, so, n, sizeOf);
    return next ? withOne(so, next) : so;
  }, beds);

/** In the part of the bed where the fewest others lose by making way. */
function makeRoom(board: Board, crop: number, site: number, { rest, guests }: Others): Weighed {
  const { sites, stored, arrangerFor, sizeOf, known } = board;
  const size = sizeOf(crop, site);
  const there = rest[site] ?? [];
  const parts = size === null ? [] : partsFor({ sites }, site, there, size);
  const ways = parts.flatMap((part): Weighed[] => {
    const mask = maskFor(part);
    const isInTheWay = (entry: Entry) =>
      Boolean(maskFor(entry.part) & mask) && !stored.get(entry.crop)?.isLocked;
    const out = there.filter(isInTheWay).map((entry) => entry.crop);
    const others = [...out, ...guests].sort(
      (a, b) => Number(known.isFiller(a)) - Number(known.isFiller(b)),
    );
    const isFree = (n: number) => n === crop || others.includes(n);
    const arranger = arrangerFor(isFree, { chosen: crop });
    const found = { site, entry: { crop, part } };
    const first = withOne(without(rest, out), found);
    if (out.length === 0 || !arranger.settle(site, first[site] ?? [])) return [];
    const beds = withAll(board, arranger, first, others);
    return [weigh(board, { arranger, beds, found, out: others })];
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
