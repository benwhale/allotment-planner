/** What goes into a bed: a crop, one from the grow list, or a plan that is changed or moved. */
import { bounds, localBedShape } from '@/domain/geometry';
import { type Dates, nextSeason } from '@/domain/grow-list';
import { settle } from '@/domain/grow-list/company';
import { NEW, type Wanted, wantedBy, wantedFor } from '@/domain/grow-list/wanted';
import type { RotationLevel } from '@/domain/rotation';
import { isThereAmong } from '@/domain/sharing';
import type { Bed, Crop, CropMethod, GrowItem } from '@/domain/types';
import { checkRotation, type Records } from './advice';
import type { Grown } from './grown';
import { type Filled, listedAs, plannedAs } from './known';
import { asPlanting, type UsualSharers } from './mix';
import { type Place, type Proposal, propose, usualWish } from './propose';
import type { Own } from './when';

/** What is wanted of a crop, in the words of the grow list. Only what is on the list has an id. */
export type Listed = Pick<GrowItem, 'seasonYear'> &
  Partial<
    Pick<
      GrowItem,
      | 'id'
      | 'start'
      | 'methodId'
      | 'amount'
      | 'plants'
      | 'succession'
      | 'varietyId'
      | 'varietyName'
      | 'seedPacketId'
    >
  >;

export interface Subject {
  crop: Crop;
  /** For a new planting, unless the grow list names another. */
  varietyId?: string | undefined;
  /** The packet in the seed box that a new planting is started from. */
  packetId?: string | undefined;
  /** How a new planting is to be started, unless the grow list knows better. */
  method?: CropMethod | undefined;
  /** The dates that were suggested for a new planting. */
  dates?: Dates | undefined;
  /** What the grow list says about it. */
  item?: Listed | undefined;
  /** How many people the plot feeds, for how much of it that is. */
  household?: number | undefined;
  /** A planting that is only planned so far, with its repeat sowings, to change or to move. */
  plan?:
    | { plantings: readonly Grown[]; bed: Pick<Bed, 'id' | 'name' | 'shape'> | null }
    | undefined;
  /** It was sown or planted today, and is only written down. */
  isDone?: boolean | undefined;
  /** With whom it is to share its ground. */
  sharers?: UsualSharers | undefined;
}

export const varietyIn = ({ varieties }: Crop, id: string | undefined) =>
  varieties.find((variety) => variety.id === id);

/** What it asks of a bed, in the words of the ranking of the beds. */
export function wantedOf(
  { crop, varietyId, method, item, plan, household }: Subject,
  { frost, today }: Pick<Place, 'frost' | 'today'>,
): Wanted {
  const [first, ...later] = plan?.plantings ?? [];
  if (first) return wantedBy([first.row, ...later.map(({ row }) => row)], first);
  const variety = varietyIn(crop, item?.varietyId) ?? varietyIn(crop, varietyId);
  const methodId = item?.methodId ?? method?.id;
  if (item) return wantedFor({ ...item, methodId }, { crop, variety }, household);
  return { crop, variety, methodId, seasonYear: nextSeason({ crop, variety }, frost, today) };
}

/** What is known about it before anybody changes anything, as far as this bed goes. */
export function knownFor(
  { crop, varietyId, item, plan, household, sharers = {} }: Subject,
  bed: Pick<Bed, 'id'>,
  place: Place,
): Filled {
  const said = plan?.plantings[0]?.row ?? item;
  const found = varietyIn(crop, said?.varietyId);
  const own = plan
    ? plannedAs(plan.plantings, bed, plan.bed ?? undefined, place)
    : item
      ? listedAs(
          item,
          { crop, variety: found ?? varietyIn(crop, varietyId) },
          { ...place, household },
        )
      : {};
  return {
    variety: {
      id: found?.id,
      name: found?.name ?? said?.varietyName,
      // A plan without a packet has been seen without one. For what is new, one can still be found.
      packetId: said?.seedPacketId ?? (plan ? null : undefined),
    },
    own: sharedBy(own, sharers, plan?.plantings[0]?.row.createdAt),
  };
}

/**
 * What the form opens with: what is known, and what came along with a new planting. Dates that were
 * suggested go with the way they were worked out for. The time that the grow list has is behind them,
 * for when they are dropped because of something else.
 */
export function begunWith(
  known: Own,
  { method, dates, plan }: Pick<Subject, 'method' | 'dates' | 'plan'>,
): Own {
  if (plan || !method) return known;
  if (!dates) return { ...known, method: known.method ?? method };
  return { ...known, method, kept: [dates] };
}

/** Nothing is sown again and again on ground that is shared. */
function sharedBy(
  own: Own,
  { among, around, anew }: UsualSharers,
  createdAt: number | undefined,
): Own {
  const once = { ...own, repeat: undefined };
  if (among) return { ...once, ...(anew && { method: anew, kept: undefined }), among, createdAt };
  return around ? { ...once, around } : own;
}

/**
 * The whole planting, with what somebody set and the rest as it usually is. With a packet to start
 * from, `from` is the crop with only the ways that this allows. Those that it is to share its ground
 * with can be gone by its time, because it is too late for it this season or the user wants it then.
 * It has ground of its own then, and `wish.among` or `wish.around` is empty.
 */
export function proposalFor(
  { crop, variety }: Pick<Proposal, 'crop' | 'variety'>,
  own: Own,
  place: Place,
  from: Crop = crop,
): Proposal {
  const usual = usualWish({ crop: from, variety }, place, own);
  const method = own.method ?? usual.method;
  const wish = { ...usual, ...own, method, isMethodChosen: own.method !== undefined };
  const proposal = propose({ crop, variety }, wish, place);
  const { among, around } = own;
  const [sowing] = proposal.sowings;
  if (among && sowing && !isThereAmong(sowing, among)) {
    return proposalFor({ crop, variety }, { ...own, among: undefined }, place, from);
  }
  const left = around && takenBy(proposal, around, place);
  if (left?.length === around?.length) return proposal;
  const those = left?.length ? left : undefined;
  return proposalFor({ crop, variety }, { ...own, around: those }, place, from);
}

const LEVELS: readonly RotationLevel[] = ['ok', 'caution', 'avoid'];

/**
 * The same, but it begins at the other end of the bed when its family was at this one and only there.
 * Where somebody has said where it goes, or it stands already, that is where it is.
 */
export function proposalClear(
  growing: Pick<Proposal, 'crop' | 'variety'>,
  own: Own,
  {
    bed,
    records,
    ...place
  }: Omit<Place, 'bed'> & { bed: Pick<Bed, 'id' | 'shape'>; records: Records },
  from?: Crop,
): Proposal {
  const there: Place = { ...place, bed };
  const proposal = proposalFor(growing, own, there, from);
  const { near, among, started, amount } = proposal.wish;
  const isSettled = near || among || started || 'region' in amount || 'spots' in amount;
  const levelOf = (one: Proposal) => LEVELS.indexOf(checkRotation(one, bed.id, records).level);
  const level = levelOf(proposal);
  if (isSettled || level === 0) return proposal;
  const { x, y, w, h } = bounds(localBedShape(bed.shape));
  const other = proposalFor(growing, { ...own, near: { x: x + w, y: y + h } }, there, from);
  return levelOf(other) < level && other.space === proposal.space ? other : proposal;
}

/** Which of some crops in the bed can grow among this one as the main crop, at the time that it has. */
function takenBy(proposal: Proposal, around: readonly Grown[], place: Place): Grown[] {
  const { bed } = place;
  const bedId = around[0]?.row.bedId ?? null;
  const main = asPlanting(proposal, place, { id: NEW, plotId: '', bedId });
  const move = { to: bed, from: bed, all: around };
  return main ? settle(main, around, move).map(({ guest }) => guest) : [];
}
