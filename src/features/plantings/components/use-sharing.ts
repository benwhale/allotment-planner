/** What shares the ground with a crop while its form is open. */
import { useMemo, useState } from 'react';
import { packetAfter } from '@/domain/seeds';
import { guestsFor, hostOf } from '@/domain/sharing';
import type { Bed, Crop, GrowItem } from '@/domain/types';
import type { Records } from '../model/advice';
import type { Grown } from '../model/grown';
import {
  asPlanting,
  type Companion,
  companionsOf,
  type Follower,
  followersOf,
  following,
  type GuestOption,
  guestOptions,
  hostIn,
  pickedOf,
} from '../model/guests';
import { listedWith } from '../model/known';
import { type Among, amongOf } from '../model/mix';
import { besides } from '../model/plan';
import type { Place, Proposal } from '../model/propose';
import { proposalFor, type Subject } from '../model/subject';
import { growAmong, type Own } from '../model/when';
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
  /** What the crop could go in among, or goes in among already. */
  among: Among | undefined;
  /** What it would come to there, for as long as it has ground of its own. */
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
  /** The plans that go along with a plan. */
  followers: readonly Follower[];
  /** What waits in pots to go in among it, but cannot wait for as long as that would take now. */
  staying: readonly Grown[];
  /** What is picked or goes along, to be drawn. */
  companions: readonly Companion[];
  /** What becomes of one that was to grow among something, when it cannot. */
  words: string | undefined;
}

export function useSharing({
  subject: { crop, plan, among: known },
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
  const others = useMemo(() => besides(plan?.plantings ?? [], all), [plan, all]);
  const { wish, sowings } = proposal;

  const followers = useMemo(
    () => following(plan?.plantings ?? [], proposal, bed, plan?.bed ?? undefined, all, place),
    [plan, proposal, bed, all, place],
  );
  const staying = useMemo(() => {
    const along = new Set(followers.map(({ grown }) => grown.row.id));
    return followersOf(plan?.plantings ?? [], all).filter(({ row }) => !along.has(row.id));
  }, [plan, all, followers]);
  // What others are to grow among cannot go in among something itself.
  const isHost = followers.length > 0 || staying.length > 0;
  const host = useMemo(
    () => (isHost ? undefined : hostIn(proposal, others, bed, place)),
    [isHost, proposal, others, bed, place],
  );
  const among = useMemo(
    () => wish.among ?? known ?? (host && amongOf(host, others)),
    [wish.among, known, host, others],
  );
  const offer = useMemo(
    () =>
      among && !wish.among ? proposalFor(proposal, growAmong(among, own), place, from) : undefined,
    [among, wish.among, proposal, own, place, from],
  );
  // There can be nothing to grow among when it could be there, or when the user wants it.
  const isThere = !offer || offer.wish.among !== undefined;
  const isMain = !plan && !wish.started && !wish.among && sowings.length === 1;
  const partners = useMemo(
    () => (isMain ? guestsFor(crop.id).flatMap(({ cropId }) => records.crops(cropId) ?? []) : []),
    [isMain, crop, records],
  );
  const options = useMemo(() => {
    const id = { id: 'main', plotId: bed.plotId, bedId: bed.id };
    const main = isMain && picked ? asPlanting(proposal, place, id) : undefined;
    return main && picked
      ? guestOptions([main], picked, place, lookupFrom(records, items, place))
      : [];
  }, [isMain, picked, proposal, bed, place, records, items]);
  const guests = useMemo(() => pickedOf(options), [options]);
  const companions = useMemo(
    () => (isHost ? followers : companionsOf(guests)),
    [isHost, followers, guests],
  );
  return {
    among: isThere ? among : undefined,
    offer: isThere ? offer : undefined,
    partners,
    picked,
    setPicked,
    options,
    guests,
    followers,
    staying,
    companions,
    words: wish.among
      ? undefined
      : known && !isThere
        ? notThereWords(known)
        : wordsFor(plan, { bed, all }),
  };
}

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

function wordsFor(
  plan: Subject['plan'],
  { bed, all }: Pick<Around, 'bed' | 'all'>,
): string | undefined {
  const [first] = plan?.plantings ?? [];
  const before = first && plan?.bed?.id !== bed.id ? hostOf(first, all) : undefined;
  return before && groundOfItsOwnWords(before);
}
