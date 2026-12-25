/** What goes into a bed: a crop, one from the grow list, or a plan that is changed or moved. */
import { isThereWith } from '@/domain/sharing';
import type { Bed, Crop, CropMethod, GrowItem } from '@/domain/types';
import type { Grown } from './grown';
import { type Filled, listedAs, plannedAs } from './known';
import type { Among } from './mix';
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
  /** What the grow list says about it. */
  item?: Listed | undefined;
  /** A planting that is only planned so far, with its repeat sowings, to change or to move. */
  plan?:
    | { plantings: readonly Grown[]; bed: Pick<Bed, 'id' | 'name' | 'shape'> | null }
    | undefined;
  /** What it is to grow among, on the same ground. */
  among?: Among | undefined;
}

export const varietyIn = ({ varieties }: Crop, id: string | undefined) =>
  varieties.find((variety) => variety.id === id);

/** What is known about it before anybody changes anything, as far as this bed goes. */
export function knownFor(
  { crop, varietyId, item, plan, among }: Subject,
  bed: Pick<Bed, 'id'>,
  place: Place,
): Filled {
  const said = plan?.plantings[0]?.row ?? item;
  const found = varietyIn(crop, said?.varietyId);
  const own = plan
    ? plannedAs(plan.plantings, bed, plan.bed ?? undefined, place)
    : item
      ? listedAs(item, { crop, variety: found ?? varietyIn(crop, varietyId) }, place)
      : {};
  return {
    variety: {
      id: found?.id,
      name: found?.name ?? said?.varietyName,
      // A plan without a packet has been seen without one. For what is new, one can still be found.
      packetId: said?.seedPacketId ?? (plan ? null : undefined),
    },
    own: among ? amongThem(own, among, plan?.plantings[0]?.row.createdAt) : own,
  };
}

/** Among others it has as much room as they leave, and nothing is sown there again and again. */
const amongThem = (own: Own, among: Among, createdAt: number | undefined): Own => ({
  ...own,
  repeat: undefined,
  among,
  createdAt,
});

/**
 * The whole planting, with what somebody set and the rest as it usually is. With a packet to start
 * from, `from` is the crop with only the ways that this allows. At a time that the user gave, there
 * can be nobody there to grow among, and then it has ground of its own.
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
  if (!isAlone(proposal)) return proposal;
  return proposalFor({ crop, variety }, { ...own, among: undefined }, place, from);
}

const isAlone = ({ wish: { among, start, started }, sowings: [sowing] }: Proposal): boolean => {
  const host = among?.[0].ground;
  return Boolean(host && sowing && (start || started) && !isThereWith(host, sowing));
};
