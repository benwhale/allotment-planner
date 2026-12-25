/** What grows among a main crop: what could, and what goes along when that is planned anew. */
import type { Vec } from '@/domain/geometry';
import {
  followersOf,
  guestsThere,
  hostFor,
  type Settled,
  settle,
} from '@/domain/grow-list/company';
import { setOut } from '@/domain/grow-list/plots';
import { aloneIn, NEW, sharedIn } from '@/domain/grow-list/wanted';
import { seasonYearOf } from '@/domain/schedule';
import { amongOf, companyFor, guestsFor, type Partner, startOf } from '@/domain/sharing';
import type { Fit } from '@/domain/spacing';
import type { Bed, Crop, GrowItem, Planting } from '@/domain/types';
import { type Grown, phaseOf } from './grown';
import { type Among, asPlanting, grownAs, type Sharers, type UsualSharers } from './mix';
import { type Place, type Proposal, propose, type Sowing } from './propose';
import { proposalFor, type Subject, varietyIn, wantedOf } from './subject';

// ── What could grow there ────────────────────────────────────────────────────

export interface GuestOption {
  partner: Partner;
  crop: Crop;
  /** The main crop has gone by the time that it could be there, so it cannot be picked. */
  isTooLate: boolean;
  isPicked: boolean;
  /** The crop on the grow list that this would be, with the variety and the packet that it names. */
  item: GrowItem | undefined;
  proposal: Proposal;
}

/**
 * The crops that are known to do well among one, but for those that are there. The ones that are
 * picked are set out in the order in which they go in, which is that of their planting once they
 * are saved, and what is not picked round all of them.
 */
export function guestOptions(
  among: Among,
  picked: readonly Crop['id'][],
  place: Place,
  { cropOf, itemFor }: Lookup,
): GuestOption[] {
  const optionFor = (crop: Crop, all: Among): Pick<GuestOption, 'item' | 'proposal'> => {
    const usual = proposalFor({ crop, variety: undefined }, { among: all }, place);
    const item = itemFor?.(usual);
    const variety = varietyIn(crop, item?.varietyId);
    if (!variety) return { item, proposal: usual };
    return { item, proposal: proposalFor({ crop, variety }, { among: all }, place) };
  };
  const partners = guestsFor(among[0].crop.id).flatMap((partner) => {
    const crop = cropOf(partner.cropId);
    const isThere = among.some((g) => g.crop.id === partner.cropId && phaseOf(g) !== 'past');
    return crop && !isThere ? [{ partner, crop }] : [];
  });
  const dayOf = (crop: Crop) => {
    const { guest } = optionFor(crop, among).proposal;
    return guest ? startOf(guest) : '';
  };
  const chosen = partners
    .filter(({ crop }) => picked.includes(crop.id))
    .map(({ crop }) => ({ crop, day: dayOf(crop) }))
    .sort((a, b) => a.day.localeCompare(b.day));
  const known = new Map<Crop['id'], ReturnType<typeof optionFor>>();
  let all = among;
  for (const { crop } of chosen) {
    const found = optionFor(crop, all);
    known.set(crop.id, found);
    if (found.proposal.guest) all = [...all, found.proposal.guest];
  }
  return partners.map(({ partner, crop }) => {
    const found = known.get(crop.id);
    const { item, proposal } = found ?? optionFor(crop, all);
    const { guest } = proposal;
    const option = { partner, crop, isTooLate: !guest, isPicked: false, item, proposal };
    if (!found || !guest) return option;
    // Those that go in after it have a say in how it does there as well, and what is ticked has a
    // line of its own for what the others do to it.
    const upset = proposal.upset?.filter(({ one }) => among.includes(one)) ?? [];
    return {
      ...option,
      isPicked: true,
      proposal: { ...proposal, company: companyFor(guest, all), upset },
    };
  });
}

/** Where the crops are looked up, and the one on the grow list that a proposal is for. */
interface Lookup {
  cropOf: (id: string) => Crop | undefined;
  itemFor?: ((proposal: Proposal) => GrowItem | undefined) | undefined;
}

/** What is picked, in the order in which it goes in and is to be saved. */
export const pickedOf = (options: readonly GuestOption[]): GuestOption[] =>
  options.filter(({ isPicked }) => isPicked).sort((a, b) => plannedOn(a) - plannedOn(b));

const plannedOn = ({ proposal }: GuestOption): number => proposal.guest?.row.createdAt ?? 0;

/** The same, to be drawn with what they grow among. */
export const companionsOf = (picked: readonly GuestOption[]): Companion[] =>
  picked.flatMap(({ proposal: { guest, sowings } }) => {
    const [sowing] = sowings;
    return guest && sowing ? [{ grown: guest, fit: sowing.fit }] : [];
  });

// ── With whom a crop shares its ground ───────────────────────────────────────

/** The plot as a crop finds it that goes into a bed. */
interface Around {
  bed: Pick<Bed, 'id'>;
  place: Place;
  /** Everything on the plot. */
  all: readonly Grown[];
}

/**
 * With whom a crop that is new to a bed shares its ground there, unless the user says otherwise.
 * Nobody, if there is ground of its own for it.
 */
export function usualSharers(
  subject: Subject,
  { bed, place, all }: Around,
  /** A place in the bed that somebody points at. Free ground there is meant, however small. */
  near?: Vec,
): UsualSharers {
  const wanted = wantedOf(subject, place);
  const plot = { place, bedId: bed.id, all, from: subject.plan?.bed ?? undefined };
  const { among, around, anew } = sharedIn(wanted, aloneIn(wanted, place, near), plot, near) ?? {};
  return { among, around, anew };
}

const inBed = (some: readonly Grown[], { id }: Pick<Bed, 'id'>): Grown[] =>
  some.filter(({ row }) => row.bedId === id);

/**
 * With whom it could share its ground there: those that it is known to do well with, or else a main
 * crop that has the ground that it wants.
 */
export function sharersFor(
  proposal: Pick<Proposal, 'crop' | 'variety' | 'wish' | 'shares'>,
  { bed, place, all }: Around,
  /** Others are to grow among it, so it cannot go in among anything itself. */
  isHost = false,
): Sharers {
  const here = inBed(all, bed);
  const { crop, variety, wish, shares } = proposal;
  // In a full bed it is put off until the others are out.
  const { sowings } = propose({ crop, variety }, wish, { ...place, neighbours: [] });
  const [usual] = sowings as [Sowing, ...Sowing[]];
  const newcomer = { growing: { crop, variety }, usual };
  const host = isHost ? undefined : hostFor(newcomer, here);
  if (host) return { among: amongOf(host, here) };
  const around = guestsThere(newcomer, here);
  if (around.length > 0) return { around };
  const isInTheWay = ({ row }: Grown) => !row.hostId && shares.some(({ id }) => id === row.id);
  const other = isHost ? undefined : here.find(isInTheWay);
  return other ? { among: amongOf(other, here) } : {};
}

// ── What grows among a crop from now on ──────────────────────────────────────

/** One that grows among a proposal, and how it is set out there. */
export interface Companion {
  grown: Grown;
  fit: Fit;
}

/** One that is there already or goes along with a plan, and what is stored of it from then on. */
export interface Follower extends Companion {
  /** It was in the bed before the main crop, which takes it in. */
  isTakenIn: boolean;
  /** As it was until then. */
  before: Grown;
  /** The number of plants that it was to have, if it makes do with fewer. */
  cutFrom: number | undefined;
  /** What it shares its ground with there. */
  among: Among;
  fields: Pick<
    Planting,
    | 'plotId'
    | 'bedId'
    | 'hostId'
    | 'region'
    | 'methodId'
    | 'plan'
    | 'pinned'
    | 'plantCount'
    | 'rowDirectionDeg'
    | 'seasonYear'
  >;
}

function followerFrom(
  { guest, there, fit, cutFrom, among }: Settled<Grown>,
  isTakenIn: boolean,
): Follower {
  const { plotId, bedId, hostId, region, methodId, plan, pinned = [] } = there.planting;
  const { plantCount, rowDirectionDeg, seasonYear } = guest.row;
  const [host, ...mates] = among;
  // What is in the ground stays as it is set out.
  const isIn = phaseOf(guest) === 'now';
  return {
    grown: grownAs(there),
    fit,
    isTakenIn,
    before: guest,
    cutFrom,
    among: [grownAs(host), ...mates.map(grownAs)],
    fields: {
      plotId,
      bedId,
      hostId,
      region,
      methodId,
      plan,
      pinned: pinned.length > 0 ? pinned : undefined,
      seasonYear: isIn ? seasonYear : (seasonYearOf(plan) ?? seasonYear),
      ...(isIn ? { plantCount, rowDirectionDeg } : setOut(fit)),
    },
  };
}

type Ground = Pick<Bed, 'id' | 'plotId' | 'shape'>;

/**
 * What grows among a crop once it is in its bed: what goes along with a plan that is changed or
 * moved, and what is there already and is taken in.
 */
export function following(
  plan: readonly Grown[],
  proposal: Proposal,
  to: Ground,
  from: Pick<Bed, 'shape'> | undefined,
  all: readonly Grown[],
  place: Pick<Place, 'frost' | 'today'>,
): Follower[] {
  const { around = [] } = proposal.wish;
  const hosts = plan.length > 0 ? plan : [undefined];
  return hosts.flatMap((host, nth) => {
    const where = { id: host?.row.id ?? NEW, plotId: to.plotId, bedId: to.id, nth };
    const there = asPlanting(proposal, place, where);
    if (!there) return [];
    const guests = [...(host ? followersOf([host], all) : []), ...(nth === 0 ? around : [])];
    return settle(there, guests, { to, from: from ?? to, all }).map((settled) =>
      followerFrom(settled, around.includes(settled.guest)),
    );
  });
}

/** A main crop that nobody has stored yet with what it takes in, for more to go in among them. */
export function mixFrom(
  proposal: Proposal,
  takenIn: readonly Follower[],
  { id: bedId, plotId }: Pick<Bed, 'id' | 'plotId'>,
  place: Pick<Place, 'frost' | 'today'>,
): Among | undefined {
  const main = asPlanting(proposal, place, { id: NEW, plotId, bedId });
  return main && [main, ...takenIn.map(({ grown }) => grown)];
}

/** What grows among one planting, once that is `there`. */
export const goingWith = (
  host: Grown,
  there: Grown,
  to: Ground,
  from: Pick<Bed, 'shape'>,
  all: readonly Grown[],
): Follower[] =>
  settle(there, followersOf([host], all), { to, from, all }).map((settled) =>
    followerFrom(settled, false),
  );
