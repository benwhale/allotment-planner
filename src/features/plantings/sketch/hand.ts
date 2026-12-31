/** What is in hand while sketching, how well each bed suits it, and where it would land. */
import type { Vec } from '@/domain/geometry';
import { toBedLocal } from '@/domain/geometry';
import { nextSeason, outlookFor, plantedItems, seasonFor } from '@/domain/grow-list';
import { type BedChoice, bedsFor, type PlotRecords } from '@/domain/grow-list/beds';
import type { Wanted } from '@/domain/grow-list/wanted';
import { titleOf } from '@/domain/schedule';
import { isForBeds } from '@/domain/spacing';
import type { Bed, GrowItem } from '@/domain/types';
import { type Records, recordsWithout } from '../model/advice';
import { type Growing, type Grown, nameOf, placeIn } from '../model/grown';
import { type Follower, following, usualSharers } from '../model/guests';
import type { VarietyChoice } from '../model/known';
import { besides, type UsualSharers } from '../model/mix';
import { amongFor, plannedWith, type WayOut, wayOutOf } from '../model/plan';
import { asMuchAs, type Proposal, plantsIn } from '../model/propose';
import {
  begunWith,
  knownFor,
  proposalClear,
  proposalFor,
  type Subject,
  varietyIn,
  wantedOf,
} from '../model/subject';

/**
 * A crop on the grow list that has no bed, a plan, or any crop of the library. The rest follows
 * from what is stored.
 */
export interface Held {
  kind: 'item' | 'plan' | 'crop';
  id: string;
  /** Of a crop of the library. */
  varietyId?: string | undefined;
}

export interface Hand {
  held: Held;
  /** 'Leek ‘Musselburgh’' */
  name: string;
  subject: Subject;
  /** What it asks of a bed. */
  wanted: Wanted;
  /** How a plan would leave its bed. Absent for what has no bed yet. */
  way?: WayOut | undefined;
}

/** What the plot and the list hold at the moment. */
export interface Sketched {
  all: readonly Grown[];
  items: readonly GrowItem[];
  beds: readonly Bed[];
  growing: Growing;
  /** What the advice goes by. With it a crop that nobody points a place out for keeps clear of its family. */
  advice?: Records;
}

/** Null when it is not there any more, or not to be moved any more: it was sown in the meantime. */
export function handFrom(held: Held, { all, items, beds, growing }: Sketched): Hand | null {
  const { kind, id } = held;
  const { catalogue, frost, today } = growing;
  const inHand = (name: string, subject: Subject): Hand => ({
    held,
    name,
    subject: { ...subject, household: growing.household },
    wanted: wantedOf({ ...subject, household: growing.household }, growing),
  });
  if (kind === 'crop') {
    const crop = catalogue.crop(id);
    if (!crop || !isForBeds(crop)) return null;
    const variety = catalogue.variety(id, held.varietyId);
    const seasonYear = nextSeason({ crop, variety }, frost, today);
    const item = { seasonYear, varietyId: variety?.id, varietyName: variety?.name };
    return inHand(titleOf(crop, variety?.name), { crop, item });
  }
  if (kind === 'plan') {
    const planting = all.find(({ row }) => row.id === id);
    const plantings = planting ? plannedWith(planting, all) : [];
    if (!planting || !plantings.includes(planting)) return null;
    const [first = planting] = plantings;
    const { crop } = first;
    const bed = beds.find((b) => b.id === first.row.bedId) ?? null;
    return {
      ...inHand(nameOf(first), { crop, plan: { plantings, bed } }),
      way: bed ? wayOutOf(plantings, all, items) : undefined,
    };
  }
  const item = items.find((i) => i.id === id);
  const crop = item && catalogue.crop(item.cropId);
  if (!crop || !isForBeds(crop) || plantedItems(all.map(({ row }) => row)).has(id)) return null;
  const variety = catalogue.variety(crop.id, item.varietyId);
  return inHand(titleOf(crop, variety?.name ?? item.varietyName), { crop, item });
}

/** Its own plantings, which make way for themselves. */
const ownOf = ({ plan }: Subject): readonly Grown[] => plan?.plantings ?? [];

/** The season that it is for before it goes anywhere: that of a plan, or the one that is sketched. */
function seasonBefore(subject: Subject, sketched: number): number {
  const [first] = ownOf(subject);
  return first ? seasonFor(first.crop, first.row) : sketched;
}

/** The season that something was for and can no longer be started in, and the one that it goes to. */
export interface Late {
  missed: number;
  season: number;
}

export function lateFor(
  { subject, wanted }: Hand,
  sketched: number,
  { frost, today }: Pick<Growing, 'frost' | 'today'>,
): Late | null {
  const { seasonYear: season } = outlookFor(wanted, wanted, frost, today);
  const missed = seasonBefore(subject, sketched);
  return season === missed ? null : { missed, season };
}

/** Every bed, the best for it first. */
export function bedsForHand(
  hand: Hand,
  records: PlotRecords,
  { frost, today, warmth }: Pick<Growing, 'frost' | 'today' | 'warmth'>,
): BedChoice[] {
  return bedsFor(hand.wanted, records, frost, today, warmth);
}

/** How something would stand in a bed. */
export interface Landing {
  bed: Bed;
  proposal: Proposal;
  variety: VarietyChoice;
  /** What it takes the place of: its plan as it was. */
  instead: readonly Grown[];
  /** What grows among it from then on: what goes along with a plan, and what is there already. */
  followers: readonly Follower[];
  /** It is in this very place already. */
  isSame: boolean;
  /** The growing season that it goes to, if that is not the one that it was for. */
  newSeason: number | undefined;
  /** How many of its plants there is room for here, if not for all of them. */
  fewer: { fit: number; of: number } | undefined;
}

/**
 * Where a crop lands when it is put down in a bed. One that does not need all of the free ground
 * goes to the end of it that is nearest to `at`, in world centimetres.
 */
export function landIn(
  subject: Subject,
  bed: Bed,
  at: Vec | null,
  { all, growing, advice }: Pick<Sketched, 'all' | 'growing' | 'advice'>,
  sketched: number,
): Landing {
  const instead = ownOf(subject);
  const place = placeIn(bed, besides(instead, all), growing);
  const near = at ? toBedLocal(bed.shape, at) : undefined;
  const among = amongFor(instead, bed, all);
  const sharers: UsualSharers =
    subject.sharers ?? (among ? { among } : usualSharers(subject, { bed, place, all }, near));
  const known = knownFor({ ...subject, sharers }, bed, place);
  // What a suggestion came with goes along, as it does in the form.
  const own = begunWith(known.own, subject);
  const variety = { ...known.variety, packetId: subject.packetId ?? known.variety.packetId };
  const [first] = instead;
  const isHere = first !== undefined && instead.every(({ row }) => row.bedId === bed.id);
  const moved = isHere && at ? { amount: asMuchAs(first.row, bed) } : {};
  const wanted = { crop: subject.crop, variety: varietyIn(subject.crop, variety.id) };
  const asked = { ...own, ...moved, near };
  const proposal = advice
    ? proposalClear(wanted, asked, { ...place, bed, records: recordsWithout(advice, instead) })
    : proposalFor(wanted, asked, place);
  const { sowings } = proposal;
  const isSame =
    isHere &&
    sowings.length === instead.length &&
    sowings.every(({ region }, i) => isEqual(region, instead[i]?.row.region));
  const season = sowings[0] ? seasonFor(subject.crop, sowings[0]) : sketched;
  // A time that is over takes some of the repeat sowings with it, which is no matter of room.
  const { plants: each = 0 } = wantedOf(subject, growing);
  const [fit, of] = [plantsIn(proposal), first ? countOf(instead) : each * sowings.length];
  const from = subject.plan?.bed ?? undefined;
  return {
    bed,
    proposal,
    variety,
    instead,
    followers: following(instead, proposal, bed, from, all, place),
    isSame,
    newSeason: season === seasonBefore(subject, sketched) ? undefined : season,
    fewer: fit < of ? { fit, of } : undefined,
  };
}

/** The plants in all sowings. What is scattered has no number. */
const countOf = (plantings: readonly Grown[]): number =>
  plantings.reduce((sum, { row }) => sum + (row.plantCount ?? 0), 0);

const isEqual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
