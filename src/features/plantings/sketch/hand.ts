/** What is in hand while sketching, how well each bed suits it, and where it would land. */
import type { Vec } from '@/domain/geometry';
import { toBedLocal } from '@/domain/geometry';
import { nextSeason, plantedItems } from '@/domain/grow-list';
import {
  type BedChoice,
  bedsFor,
  isSameSeries,
  type PlotRecords,
  type Wanted,
  wantedBy,
} from '@/domain/grow-list/beds';
import { titleOf } from '@/domain/schedule';
import { isForBeds } from '@/domain/spacing';
import type { Bed, GrowItem } from '@/domain/types';
import { type Growing, type Grown, nameOf, placeIn } from '../model/grown';
import type { VarietyChoice } from '../model/known';
import { plannedWith } from '../model/plan';
import { asMuchAs, type Proposal } from '../model/propose';
import { knownFor, proposalFor, type Subject, varietyIn } from '../model/subject';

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
}

/** What the plot and the list hold at the moment. */
export interface Sketched {
  all: readonly Grown[];
  items: readonly GrowItem[];
  beds: readonly Bed[];
  growing: Growing;
}

/** Null when it is not there any more, or not to be moved any more: it was sown in the meantime. */
export function handFrom(held: Held, { all, items, beds, growing }: Sketched): Hand | null {
  const { kind, id } = held;
  const { catalogue, frost, today } = growing;
  if (kind === 'crop') {
    const crop = catalogue.crop(id);
    if (!crop || !isForBeds(crop)) return null;
    const variety = catalogue.variety(id, held.varietyId);
    const seasonYear = nextSeason({ crop, variety }, frost, today);
    const item = { seasonYear, varietyId: variety?.id, varietyName: variety?.name };
    return {
      held,
      name: titleOf(crop, variety?.name),
      subject: { crop, item },
      wanted: { crop, variety, seasonYear },
    };
  }
  if (kind === 'plan') {
    const planting = all.find(({ row }) => row.id === id);
    const plantings = planting ? plannedWith(planting, all) : [];
    if (!planting || !plantings.includes(planting)) return null;
    const [first = planting] = plantings;
    const { crop, variety } = first;
    const bed = beds.find((b) => b.id === first.row.bedId) ?? null;
    return {
      held,
      name: nameOf(first),
      subject: { crop, plan: { plantings, bed } },
      wanted: { crop, variety, ...wantedBy(first.row, crop) },
    };
  }
  const item = items.find((i) => i.id === id);
  const crop = item && catalogue.crop(item.cropId);
  if (!crop || !isForBeds(crop) || plantedItems(all.map(({ row }) => row)).has(id)) return null;
  const variety = catalogue.variety(crop.id, item.varietyId);
  const { start, methodId, seasonYear } = item;
  return {
    held,
    name: titleOf(crop, variety?.name ?? item.varietyName),
    subject: { crop, item },
    wanted: { crop, variety, start, methodId, seasonYear },
  };
}

/** Its own plantings, which make way for themselves. */
const ownOf = ({ plan }: Subject): readonly Grown[] => plan?.plantings ?? [];

/** Every bed, the best for it first. */
export function bedsForHand(
  hand: Hand,
  records: PlotRecords,
  { frost, today }: Pick<Growing, 'frost' | 'today'>,
): BedChoice[] {
  const own = ownOf(hand.subject);
  const plantings = records.plantings.filter((row) => !own.some((g) => isSameSeries(g.row, row)));
  return bedsFor(hand.wanted, { ...records, plantings }, frost, today);
}

/** How something would stand in a bed. */
export interface Landing {
  bed: Bed;
  proposal: Proposal;
  variety: VarietyChoice;
  /** What it takes the place of: its plan as it was. */
  instead: readonly Grown[];
  /** It is in this very place already. */
  isSame: boolean;
}

/**
 * Where a crop lands when it is put down in a bed. One that does not need all of the free ground
 * goes to the end of it that is nearest to `at`, in world centimetres.
 */
export function landIn(
  subject: Subject,
  bed: Bed,
  at: Vec | null,
  { all, growing }: Pick<Sketched, 'all' | 'growing'>,
): Landing {
  const instead = ownOf(subject);
  const others = all.filter((g) => !instead.includes(g));
  const place = placeIn(bed, others, growing);
  const { own, variety } = knownFor(subject, bed, place);
  const [first] = instead;
  const isHere = first !== undefined && instead.every(({ row }) => row.bedId === bed.id);
  const moved = isHere && at ? { amount: asMuchAs(first.row, bed) } : {};
  const near = at ? toBedLocal(bed.shape, at) : undefined;
  const proposal = proposalFor(
    { crop: subject.crop, variety: varietyIn(subject.crop, variety.id) },
    { ...own, ...moved, near },
    place,
  );
  const { sowings } = proposal;
  const isSame =
    isHere &&
    sowings.length === instead.length &&
    sowings.every(({ region }, i) => isEqual(region, instead[i]?.row.region));
  return { bed, proposal, variety, instead, isSame };
}

const isEqual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
