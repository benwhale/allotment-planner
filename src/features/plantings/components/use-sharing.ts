/** What shares the ground with a crop while its form is open. */
import { useMemo, useState } from 'react';
import { followersOf } from '@/domain/grow-list/company';
import { packetAfter } from '@/domain/seeds';
import { guestsFor, hostOf } from '@/domain/sharing';
import type { Bed, Crop, GrowItem } from '@/domain/types';
import type { Records } from '../model/advice';
import type { Grown } from '../model/grown';
import {
  type Companion,
  companionsOf,
  type Follower,
  following,
  type GuestOption,
  guestOptions,
  pickedOf,
  sharersFor,
} from '../model/guests';
import { listedWith } from '../model/known';
import { asPlanting, besides, type Sharers } from '../model/mix';
import type { Place, Proposal } from '../model/propose';
import { proposalFor, type Subject } from '../model/subject';
import { type Own, shareGround } from '../model/when';
import { groundOfItsOwnWords, notThereWords } from '../model/words';
import type { Chosen } from '../writes';

interface Around {
  bed: Bed;
  place: Place;
  all: readonly Grown[];
  records: Records;
  items: readonly GrowItem[];
}

export interface Sharing {
  /** With whom it shares its ground, or could. Empty when there is nobody. */
  sharers: Sharers;
  /** What it would come to with them, for as long as it has ground of its own. */
  offer: Proposal | undefined;
  /** The crops that do well among it. Empty when nothing can be planned with it in one go. */
  partners: readonly Crop[];
  /** Null until somebody wants to see what could go in among it. */
  picked: readonly Crop['id'][] | null;
  setPicked: (picked: readonly Crop['id'][] | null) => void;
  /** Those of the partners that are not there yet, each as it would be. */
  options: readonly GuestOption[];
  /** The ones that are ticked, in the order in which they are to be saved. */
  guests: readonly GuestOption[];
  /** What goes along with a plan. */
  along: readonly Follower[];
  /** What is there already, and grows among it from now on. */
  takenIn: readonly Follower[];
  /** What waits in pots to go in among it, but cannot wait for as long as that would take now. */
  staying: readonly Grown[];
  /** All that grows among it, to be drawn. */
  companions: readonly Companion[];
  /** What becomes of one that was to grow among something, when it cannot. */
  words: string | undefined;
}

export function useSharing({
  subject: { crop, plan, sharers: known = NOBODY },
  own,
  from,
  proposal,
  bed,
  place,
  all,
  records,
  items,
}: Around & {
  subject: Subject;
  /** What the user has set, and the crop with the ways of growing that there are for it now. */
  own: Own;
  from: Crop;
  /** What that comes to. */
  proposal: Proposal;
}): Sharing {
  const [picked, setPicked] = useState<readonly Crop['id'][] | null>(null);
  const { wish, sowings } = proposal;

  const followers = useMemo(
    () => following(plan?.plantings ?? [], proposal, bed, plan?.bed ?? undefined, all, place),
    [plan, proposal, bed, all, place],
  );
  const { along, takenIn } = useMemo(
    () => ({
      along: followers.filter(({ isTakenIn }) => !isTakenIn),
      takenIn: followers.filter(({ isTakenIn }) => isTakenIn),
    }),
    [followers],
  );
  const staying = useMemo(() => {
    const ids = new Set(along.map(({ grown }) => grown.row.id));
    return followersOf(plan?.plantings ?? [], all).filter(({ row }) => !ids.has(row.id));
  }, [plan, all, along]);
  const isHost = along.length > 0 || staying.length > 0;

  const isShared = isAnybody(wish);
  const sharers = useMemo((): Sharers => {
    if (isAnybody(wish)) return { among: wish.among, around: wish.around };
    if (isAnybody(known)) return known;
    return sharersFor(proposal, { bed, place, all: besides(plan?.plantings ?? [], all) }, isHost);
  }, [wish, known, proposal, bed, place, plan, all, isHost]);
  const offer = useMemo(
    () =>
      !isShared && isAnybody(sharers)
        ? proposalFor(proposal, shareGround(sharers, own), place, from)
        : undefined,
    [isShared, sharers, proposal, own, place, from],
  );
  // There can be nobody to share with when it could be there, or when the user wants it.
  const isThere = !offer || isAnybody(offer.wish);
  const isMissed = !isShared && !isThere && isAnybody(known);

  const isMain = !plan && !wish.started && !wish.among && sowings.length === 1;
  const partners = useMemo(
    () => (isMain ? guestsFor(crop.id).flatMap(({ cropId }) => records.crops(cropId) ?? []) : []),
    [isMain, crop, records],
  );
  const options = useMemo(() => {
    const id = { id: 'main', plotId: bed.plotId, bedId: bed.id };
    const main = isMain && picked ? asPlanting(proposal, place, id) : undefined;
    if (!main || !picked) return [];
    const mix = [main, ...takenIn.map(({ grown }) => grown)] as const;
    return guestOptions(mix, picked, place, lookupFrom(records, items, place));
  }, [isMain, picked, proposal, bed, place, takenIn, records, items]);
  const guests = useMemo(() => pickedOf(options), [options]);
  const companions = useMemo(() => [...followers, ...companionsOf(guests)], [followers, guests]);
  return {
    sharers: isThere ? sharers : NOBODY,
    offer: isThere ? offer : undefined,
    partners,
    picked,
    setPicked,
    options,
    guests,
    along,
    takenIn,
    staying,
    companions,
    words: isMissed
      ? notThereWords(known)
      : isShared
        ? undefined
        : leavingWords(plan, { bed, all }),
  };
}

const NOBODY: Sharers = {};

const isAnybody = ({ among, around }: Sharers): boolean =>
  among !== undefined || around !== undefined;

/** One of those that are ticked, ready to be saved. */
export const chosenFrom = ({ crop, item, proposal }: GuestOption, bed: Chosen['bed']): Chosen => ({
  proposal,
  bed,
  variety: {
    id: item?.varietyId,
    name: item?.varietyName,
    packetId: item && packetAfter(crop, item, proposal.wish.method.id),
  },
  asked: {},
  growItemId: item?.id,
});

/** Where to look up what could go in among a crop, and what the grow list has to say about it. */
export const lookupFrom = (
  { crops, plantings }: Records,
  items: readonly GrowItem[],
  { today }: Pick<Place, 'today'>,
) => ({
  cropOf: crops,
  itemFor: (guest: Proposal) => listedWith(guest, {}, items, plantings, today),
});

/** What to say of a plan that leaves the crop that it was to grow among. */
function leavingWords(
  plan: Subject['plan'],
  { bed, all }: Pick<Around, 'bed' | 'all'>,
): string | undefined {
  const [first] = plan?.plantings ?? [];
  const before = first && plan?.bed?.id !== bed.id ? hostOf(first, all) : undefined;
  return before && groundOfItsOwnWords(before);
}
