/** The sketch in words: one short line in the title bar, and the whole story for a screen reader. */
import type { BedChoice } from '@/domain/grow-list/beds';
import { formatAbout, formatRange } from '@/domain/reasons';
import { cropCount, cropNoun } from '@/domain/schedule';
import { isOverfull } from '@/domain/sharing';
import type { Bed, Crop } from '@/domain/types';
import { plural } from '@/ui/format';
import type { Grown } from '../model/grown';
import type { Follower } from '../model/guests';
import type { WayOut } from '../model/plan';
import type { Proposal } from '../model/propose';
import {
  amountWords,
  capital,
  cropLabel,
  cropLabels,
  listOf,
  notesOf,
  putOff,
  sharersWords,
  uncapital,
} from '../model/words';
import type { Landing, Late } from './hand';
import { type Sign, signsFor, signWords } from './signs';

/** What the line under the title has room for on a phone. Longer ones would wrap, and move the map. */
const ROOM = 42;

export const NO_BEDS = 'No beds yet. Add some with Edit layout.';

/** The first that fits, or else the last. */
export const fitting = (...lines: readonly string[]): string =>
  lines.find((line) => line.length <= ROOM) ?? lines.at(-1) ?? '';

/** Something that was done: for the title bar, and in full. */
export interface Said {
  short: string;
  full: string;
}

export const say = (full: string, ...shorter: readonly string[]): Said => ({
  short: fitting(full, ...shorter),
  full,
});

// ── A crop that is put down ──────────────────────────────────────────────────

/** As far as it is told. */
export type Told = Pick<Landing, 'newSeason' | 'fewer'> & {
  bed: Pick<Bed, 'id' | 'name'>;
  proposal: Pick<Proposal, 'crop' | 'sowings' | 'space' | 'follows'> & {
    wish: Pick<Proposal['wish'], 'among' | 'around'>;
  };
  /** What grows among it from then on. What was there before it is not planned now. */
  followers?: readonly Pick<Follower, 'isTakenIn' | 'grown' | 'before' | 'fit' | 'cutFrom'>[];
};
/** The plan that it was before, if it was one. */
type Before = { bed: Pick<Bed, 'id'> | null } | undefined;

const seasonWords = ({ newSeason }: Pick<Told, 'newSeason'>) =>
  newSeason === undefined ? '' : `for ${newSeason}`;

/** What nobody would expect of its place, before it is let go there and after. The longest first. */
function roomWords({ proposal: { space, follows, wish }, fewer, followers = [] }: Told): string[] {
  if (space === 'none') return ['No room for it'];
  if (fewer) return [`Room for ${fewer.fit} of ${fewer.of}`];
  const short = followers.find(({ fit, cutFrom }) => cutFrom !== undefined || isOverfull(fit));
  if (short) return shortWords(short);
  if (wish.around) return withWhom(wish.around, followers);
  const host = sharersWords(wish);
  if (host) return [capital(host)];
  if (follows) return [`Free from ${formatAbout(follows.by)}`];
  return space === 'enough' ? [] : ['Little room for it'];
}

/** There are not places for all of a crop that goes along or that is taken in. */
function shortWords({
  grown: { crop },
  fit: { count, capacity, tight },
  cutFrom = count,
}: Pick<Follower, 'grown' | 'fit' | 'cutFrom'>): string[] {
  const words = [`No room for all the ${cropNoun(crop)}`, 'No room for all the others'];
  if (tight) return words;
  return [`Room for ${Math.min(count, capacity)} of ${cropCount(crop, cutFrom)}`, ...words];
}

/** What it takes in, and when that is to start now. The names of several do not fit together. */
function withWhom(
  around: NonNullable<Told['proposal']['wish']['around']>,
  followers: NonNullable<Told['followers']>,
): string[] {
  const words = capital(sharersWords({ around }) ?? '');
  const taken = followers.filter(({ isTakenIn }) => isTakenIn);
  const starts = new Set(taken.flatMap((one) => putOff(one)?.now.due.from ?? []));
  const [start] = starts;
  const isOne = start && starts.size === 1 && taken.length === 1;
  const when = isOne ? [`${words}, now from ${formatRange({ from: start, to: start })}`] : [];
  return [...when, words, 'With what is there already'];
}

/** Over a bed, before the finger lets go: 'Could work. Its family was here lately.' */
export function carriedWords(
  landing: Told,
  { warnings }: Pick<BedChoice, 'warnings'>,
  sign: Sign,
): string {
  const { bed, proposal } = landing;
  const [words, when] = [signWords[sign], seasonWords(landing)];
  const [worst] = warnings;
  const place = worst?.title;
  const isPlaceBad = worst?.level === 'avoid' && proposal.space !== 'none';
  const room = isPlaceBad ? [] : roomWords(landing);
  const whys = room.length > 0 ? room : place ? [place] : [];
  const short = when ? `${words}, ${when}` : words;
  const line = `${bed.name}: ${uncapital(short)}`;
  // The sign is on the bed as well, so it is the first thing to go. The year is nowhere else.
  const heads = [`${line}. `, `${short}. `, when ? `${capital(when)}. ` : ''];
  const reasons = whys.flatMap((why) => heads.map((head) => `${head}${why}.`));
  return fitting(...reasons, `${line}.`, `${short}.`);
}

function deedOf({ bed }: Told, before: Before): string {
  if (!before?.bed) return 'planned in';
  return before.bed.id === bed.id ? 'moved within' : 'moved to';
}

/** '80 leeks moved to Bed 5' */
function wholeWords(landing: Told, before: Before): string {
  const { proposal, followers = [] } = landing;
  const along = followers.filter(({ isTakenIn }) => !isTakenIn).map(({ grown }) => grown.crop);
  const amount =
    along.length > 0 ? cropLabels([proposal.crop, ...along]) : capital(amountWords(proposal));
  const when = seasonWords(landing);
  const words = `${amount} ${deedOf(landing, before)} ${landing.bed.name}`;
  return when ? `${words} ${when}` : words;
}

/** What was done, for the history: '21 sweetcorn planned in Bed 5, with the winter squashes'. */
export function landedLabel(landing: Told, before: Before): string {
  const words = wholeWords(landing, before);
  const sharers = sharersWords(landing.proposal.wish);
  return sharers ? `${words}, ${sharers}` : words;
}

/** The same once it is done. The name of a crop is short of its number, and the bed's of both. */
export function landedWords(landing: Told, before: Before): Said {
  const { proposal, bed } = landing;
  const noun = cropLabel(proposal.crop);
  const deed = deedOf(landing, before);
  const [act] = deed.split(' ');
  const [when, rooms] = [seasonWords(landing), roomWords(landing)];
  const shorter = [
    `${noun} ${deed} ${bed.name}`,
    `${capital(deed)} ${bed.name}`,
    `${noun} ${act}`,
  ].map((line) => (when ? `${line} ${when}` : line));
  const lines = [wholeWords(landing, before), ...shorter];
  // What it finds there matters more than what was done, which can be seen.
  const there = when ? `${bed.name} ${when}` : bed.name;
  const [full = '', ...rest] = [
    ...rooms.flatMap((room) => [
      ...lines.map((line) => `${line}. ${room}.`),
      `In ${there}, ${uncapital(room)}.`,
      when ? `${room}, ${when}.` : `${room}.`,
    ]),
    ...lines.map((line) => `${line}.`),
  ];
  return say(full, ...rest);
}

/** A plan that has left its bed, for the history and for the title bar. */
export function leftWords(
  crop: Crop,
  plan: readonly Pick<Grown, 'row'>[],
  bed: Pick<Bed, 'name'>,
  {
    isOpen,
    hasBegun,
    along = [],
  }: Pick<WayOut, 'isOpen' | 'hasBegun'> & {
    /** What was to grow among it, and has left with it. */
    along?: readonly { plantings: readonly Pick<Grown, 'row' | 'crop'>[] }[];
  },
): Said & { label: string } {
  const guests = along.flatMap(({ plantings }) => plantings);
  // Once the crop has been sown, only the sowings to come go.
  const what = hasBegun
    ? plural(plan.length, 'sowing')
    : cropLabels([crop, ...guests.map((g) => g.crop)]);
  const [act, deed] = isOpen ? ['Taken out', 'taken out of'] : ['Dropped', 'dropped from'];
  const notes = notesOf([...plan, ...guests]);
  const lost = notes === 0 ? '' : `, without its ${notes > 1 ? 'notes' : 'note'}`;
  const label = `${what} ${deed} ${bed.name}`;
  return {
    label,
    ...say(`${label}${lost}.`, `${capital(deed)} ${bed.name}${lost}.`, `${act}${lost}.`),
  };
}

// ── Which beds there are ─────────────────────────────────────────────────────

/** The beds under each sign, in the order that they came. */
function bySign<T extends Pick<BedChoice, 'bed' | 'suits' | 'isBest'>>(
  choices: readonly T[],
): Record<Sign, T[]> {
  const signs = signsFor(choices);
  const under = (sign: Sign) => choices.filter(({ bed }) => signs[bed.id] === sign);
  return {
    best: under('best'),
    good: under('good'),
    possible: under('possible'),
    poor: under('poor'),
  };
}

const lateWords = ({ missed, season }: Late) => `Too late for ${missed}, so for ${season}.`;

/** Which beds suit the crop in hand, best first: 'Best in Bed 4 or Bed 6. Tap a bed.' */
export function bestWords(
  choices: readonly Pick<BedChoice, 'bed' | 'suits' | 'isBest'>[],
  late?: Late | null,
): string {
  if (choices.length === 0) return NO_BEDS;
  if (late) return `${lateWords(late)} Tap a bed.`;
  const { best, good, possible } = bySign(choices);
  const names = (some: readonly Pick<BedChoice, 'bed'>[]) =>
    some.map(({ bed }) => bed.name).join(' or ');
  if (best.length > 0) {
    return fitting(
      `Best in ${names(best)}. Tap a bed.`,
      `Best in ${names(best)}.`,
      'Best where the star is. Tap a bed.',
    );
  }
  if (good.length > 0) return `Good in any of ${good.length} beds. Tap one.`;
  if (possible.length > 0 && possible.length <= 2) {
    return fitting(
      `Could work in ${names(possible)}. Tap a bed.`,
      `Could work in ${names(possible)}.`,
      `Could work in ${possible.length} beds.`,
    );
  }
  if (possible.length > 0) return `Could work in ${possible.length} beds. Tap one.`;
  return 'No bed suits it well. Tap any bed.';
}

/** Where what there is to choose from stands: under the plot, or on a computer beside it. */
const whereWords = (isBeside: boolean) => (isBeside ? 'at the side' : 'below');

/** What to do with a crop that was picked on the plot. */
export const pickedWords = ({ status }: Pick<Grown, 'status'>, isBeside = false): string =>
  status === 'planned'
    ? `Drag it to another bed, or choose ${whereWords(isBeside)}.`
    : 'Growing already, so it stays there.';

/** What to do with nothing in hand and nothing just done. */
export const idleWords = (
  { waiting, beds }: { waiting: number; beds: number },
  isBeside = false,
): string => {
  if (beds === 0) return NO_BEDS;
  return waiting > 0
    ? `Pick a crop ${whereWords(isBeside)}, or tap a bed.`
    : 'Tap a bed to plan something for it.';
};

/** For a screen reader, when a crop is taken in hand: which beds there are for it. */
export function handWords(name: string, choices: readonly BedChoice[], late?: Late | null): string {
  const when = late ? ` ${lateWords(late)}` : '';
  const named = (words: string, some: readonly BedChoice[]) =>
    some.length > 0 ? ` ${words} ${listOf(some.map(({ bed }) => bed.name))}.` : '';
  const { best, good, possible } = bySign(choices);
  return `${name} in hand.${when}${named('Best in', best)}${named('Good in', good)}${named('Could work in', possible)}`;
}
