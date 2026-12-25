/** What goes into a bed: a crop, one from the grow list, or a plan that is changed or moved. */
import type { Bed, Crop, GrowItem } from '@/domain/types';
import type { Grown } from './grown';
import { type Filled, listedAs, plannedAs } from './known';
import { type Place, type Proposal, propose, usualWish } from './propose';
import type { Own } from './when';

/** What is wanted of a crop, in the words of the grow list. Only what is on the list has an id. */
export type Listed = Pick<GrowItem, 'seasonYear'> &
  Partial<
    Pick<
      GrowItem,
      'id' | 'start' | 'methodId' | 'amount' | 'succession' | 'varietyId' | 'varietyName'
    >
  >;

export interface Subject {
  crop: Crop;
  /** For a new planting, unless the grow list names another. */
  varietyId?: string | undefined;
  /** What the grow list says about it. */
  item?: Listed | undefined;
  /** A planting that is only planned so far, with its repeat sowings, to change or to move. */
  plan?:
    | { plantings: readonly Grown[]; bed: Pick<Bed, 'id' | 'name' | 'shape'> | null }
    | undefined;
}

export const varietyIn = ({ varieties }: Crop, id: string | undefined) =>
  varieties.find((variety) => variety.id === id);

/** What is known about it before anybody changes anything, as far as this bed goes. */
export function knownFor(
  { crop, varietyId, item, plan }: Subject,
  bed: Pick<Bed, 'id'>,
  place: Place,
): Filled {
  const said = plan?.plantings[0]?.row ?? item;
  const found = varietyIn(crop, said?.varietyId);
  return {
    variety: { id: found?.id, name: found?.name ?? said?.varietyName },
    own: plan
      ? plannedAs(plan.plantings, bed, plan.bed ?? undefined, place)
      : item
        ? listedAs(item, { crop, variety: found ?? varietyIn(crop, varietyId) }, place)
        : {},
  };
}

/** The whole planting, with what somebody set and the rest as it usually is. */
export function proposalFor(
  { crop, variety }: Pick<Proposal, 'crop' | 'variety'>,
  own: Own,
  place: Place,
): Proposal {
  const { start, started, notBefore } = own;
  const usual = usualWish({ crop, variety }, place, { start, started, notBefore });
  const method = own.method ?? usual.method;
  const wish = { ...usual, ...own, method, isMethodChosen: own.method !== undefined };
  return propose({ crop, variety }, wish, place);
}
