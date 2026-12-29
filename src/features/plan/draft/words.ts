/** The draft in words. */
import type { BedChoice } from '@/domain/grow-list/beds';
import {
  capital,
  describeReason,
  describeReasons,
  formatAbout,
  formatPart,
  formatRange,
  listOf,
  type ReasonNames,
} from '@/domain/reasons';
import { cropCount, cropNoun, harvestWords, stageWords } from '@/domain/schedule';
import {
  type Amount,
  type Draft,
  FOR_GOOD,
  isShort,
  type Judgement,
  type Move,
  type Need,
  PARTS,
  type PassedOver,
  type Place,
  type Placement,
  type Standing,
  type Unplaced,
} from '@/domain/suggest';
import type { Bed, Crop, DateWindow, ISODate, StageKey } from '@/domain/types';
import type { YearBar } from '@/ui/YearChart';

const about = (when: DateWindow) => formatRange(when, { about: true });
const partOf = ({ from, to }: Pick<Place, 'from' | 'to'>, of: string) =>
  capital(formatPart(to - from, of));

// ── The whole draft ──────────────────────────────────────────────────────────

/** 'half a bed', 'one bed', '7 beds' */
function bedsWords(beds: number): string {
  if (beds < 0.25) return 'a corner of a bed';
  if (beds < 0.75) return 'half a bed';
  return beds < 1.5 ? 'one bed' : `${Math.round(beds)} beds`;
}

/** How many crops have a place, and how the list compares with the plot. */
export function summaryWords({ beds, unplaced, asked, room }: Draft): string {
  const placed = beds.reduce((sum, { placements }) => sum + placements.length, 0);
  const all = placed + unplaced.length;
  if (all === 0) return 'Nothing on your list needs a place from this draft.';
  const isAll = placed === all;
  const some = `${placed || 'None'} of your ${all} crops ${placed > 1 ? 'have' : 'has'} a place.`;
  const count =
    all === 1
      ? `Your crop has ${isAll ? 'a place' : 'no place yet'}.`
      : isAll
        ? `All your ${all} crops have a place.`
        : some;
  return `${count} ${needWords({ asked, room })}`;
}

/** Once there is nothing left to draft. */
export const doneWords = (season: number, isAll: boolean): string =>
  isAll
    ? `What you chose for ${season} is in your beds. You can change it at any time.`
    : `The rest of what you chose for ${season} is in your beds. Crops without one are listed on this page.`;

/** How much ground the list asks for, beside what there is. */
export function needWords({ asked, room }: Need): string {
  if (room === 0) return 'No bed is free for it yet.';
  if (asked === 0) return `You have about ${bedsWords(room)} free.`;
  const only = asked > room ? 'only ' : '';
  return `Your list needs about ${bedsWords(asked)}, and you ${only}have about ${bedsWords(room)} free.`;
}

// ── A crop in its bed ────────────────────────────────────────────────────────

const afterWords = (after: Crop | null) => (after ? `, after the ${cropNoun(after)}` : '');
const sowingsWords = ({ sowings: { length } }: Pick<Placement, 'sowings'>) =>
  length > 1 ? ` in ${length} sowings` : '';

const plantsOf = ({ sowings }: Pick<Placement, 'sowings'>): number =>
  sowings.reduce((sum, { fit }) => sum + fit.count, 0);

/** It has a smaller place than it needs by now, such as from before the household grew. */
export const couldBeLarger = (placement: Placement): boolean =>
  placement.place.to - placement.place.from < PARTS &&
  isShort(plantsOf(placement), placement.asked);

/** ' for about 40 leeks', ' for 20 of the 40 leeks', but nothing for what is scattered. */
function plantsWords(placement: Pick<Placement, 'crop' | 'sowings' | 'asked'>): string {
  const { crop, sowings, asked } = placement;
  if (sowings.some(({ fit }) => fit.pattern === 'scatter')) return '';
  const count = plantsOf(placement);
  if (asked !== null && isShort(count, asked))
    return ` for ${count} of the ${cropCount(crop, asked)}`;
  const over = sowings.some(({ fit }) => fit.trails) ? ' trailing over the paths' : '';
  return ` for about ${cropCount(crop, count)}${over}`;
}

/** 'Among the courgettes with room for about 40 radishes' */
const amongWords = (host: Crop, placement: Pick<Placement, 'crop' | 'sowings' | 'asked'>) =>
  `Among the ${cropNoun(host)}${plantsWords(placement).replace(/^ for/, ' with room for')}`;

/** 'Half of the bed for about 40 leeks, late Jul to late Feb, after the second early potatoes.' */
export const placeWords = (placement: Placement): string => {
  const { place, from, until, after, among } = placement;
  if (among) return `${amongWords(among.crop, placement)}, ${about({ from, to: until })}.`;
  const part = `${partOf(place, 'the bed')}${plantsWords(placement)}${sowingsWords(placement)}`;
  return `${part}, ${about({ from, to: until })}${afterWords(after)}.`;
};

/** 'Half of Bed 4 for about 40 leeks, after the second early potatoes.' */
export function aboutWords(placement: Placement): string {
  const { bed, place, after, among } = placement;
  if (among) return `${amongWords(among.crop, placement)} in ${bed.name}.`;
  return `${partOf(place, bed.name)}${plantsWords(placement)}${sowingsWords(placement)}${afterWords(after)}.`;
}

/** What to know about it that is neither for the place nor against it. */
export function notesOf(
  { notes, outBy, passed = null }: Pick<Placement, 'notes' | 'outBy'> & Partial<Passed>,
  names: ReasonNames,
): string[] {
  // How long ago its family was there is no praise here, so it goes by the year.
  const { year: _, ...plain } = names;
  return [
    ...notes.map((note) => `${describeReason(note, plain)}.`),
    ...(outBy ? [`It has to be out by about ${formatAbout(outBy)}, for the crop after it.`] : []),
    ...(passed ? [passedWords(passed)] : []),
  ];
}

/** Why it is not in a bed that would be better for it. */
interface Passed {
  passed: PassedOver | null;
}

/** 'Bed 5 would suit it better by itself, but that is taken by the leeks and tomatoes.' */
function passedWords({ bed, crops }: PassedOver): string {
  const [first, second, ...more] = crops.map(cropNoun);
  const some = listOf(
    [first, second, more.length > 0 ? 'others' : undefined].filter(isWord),
    'and',
  );
  return `${bed.name} would suit it better by itself, but that is taken by the ${some}.`;
}
const isWord = (word: string | undefined): word is string => word !== undefined;

/** What speaks for a place, and everything that speaks against it, as `BedReasons` shows it. */
export function reasonsFor(
  { pros, cons, notes, passed = null }: Judgement & Partial<Passed>,
  names: ReasonNames,
  most = pros.length,
): Pick<BedChoice, 'goodWords' | 'noteWords' | 'warnings'> {
  return {
    goodWords: pros.slice(0, most).map((pro) => `${describeReason(pro, names)}.`),
    // The bed says by itself that nobody knows what grew there.
    noteWords: notesOf(
      { notes: notes.filter(({ kind }) => kind !== 'no-history'), outBy: null, passed },
      names,
    ).join(' '),
    warnings: cons.map(({ level, title, reasons }) => ({
      id: reasons.some(({ kind }) => kind === 'rotation') ? 'rotation' : title,
      level,
      title,
      detail: describeReasons(reasons, names),
    })),
  };
}

/** The same for a crop in the draft, of which there is always something to say. */
export function reasonsOf(
  placement: Judgement & Partial<Passed>,
  names: ReasonNames,
  most?: number,
) {
  const found = reasonsFor(placement, names, most);
  if (found.goodWords.length + found.warnings.length > 0) return found;
  return { ...found, goodWords: ['The ground is free for all the time it needs.'] };
}

/** When it is sown, planted out and picked, with all of its sowings. */
export function barsOf({ crop, method, sowings, harvest }: Placement): YearBar[] {
  const bar = (label: string, look: YearBar['look'], windows: DateWindow[]): YearBar[] => {
    const from = windows.map((when) => when.from).sort()[0];
    const to = windows
      .map((when) => when.to)
      .sort()
      .at(-1);
    return from && to ? [{ label, look, windows, when: about({ from, to }) }] : [];
  };
  const planned = (stage: StageKey) => sowings.flatMap(({ plan }) => plan[stage] ?? []);
  const step = (stage: StageKey, look: YearBar['look']) =>
    bar(stageWords(stage, crop, method).todo, look, planned(stage));
  return [
    ...step('sowIndoors', 'indoors'),
    ...step('sowDirect', 'outdoors'),
    ...step('plantOut', 'outdoors'),
    ...(harvest ? bar(harvestWords(crop).verb, 'harvest', [harvest]) : step('clear', 'harvest')),
  ];
}

/**
 * For what is in a bed whatever the draft says: 'Growing now. The plan counts on its ground from about
 * mid Mar.' That is sooner than the last parsnip can be lifted, which My year shows.
 */
export function standingWords({ from, until }: Pick<Standing, 'from' | 'until'>, today: ISODate) {
  const isForGood = until === FOR_GOOD;
  if (from <= today) {
    return isForGood
      ? 'Growing now, for years.'
      : `Growing now. The plan counts on its ground from about ${formatAbout(until)}.`;
  }
  const when = isForGood
    ? `from about ${formatAbout(from)}, for years`
    : about({ from, to: until });
  return `In the plan already, ${when}.`;
}

// ── Another bed ──────────────────────────────────────────────────────────────

/** What makes way: 'Bed 2 gets the onions.' */
function movedWords(
  { bed, moved }: Move,
  { cropOf, beds }: { cropOf: (itemId: string) => Crop | undefined; beds: readonly Bed[] },
): string[] {
  return [...moved].flatMap(([itemId, place]) => {
    const crop = cropOf(itemId);
    if (!crop) return [];
    const noun = cropNoun(crop);
    if (!place) return `No place is left for the ${noun}.`;
    if (place.bedId === bed.id) return `It moves the ${noun} along.`;
    const to = beds.find(({ id }) => id === place.bedId);
    return `${to?.name ?? 'Another bed'} gets the ${noun}.`;
  });
}

export type Way = Pick<BedChoice, 'bed' | 'suits' | 'roomWords' | 'goodWords' | 'warnings'> & {
  isClosed: boolean;
  move: Move;
};

/** Another bed for a crop, as `BedChoices` shows it. */
export function wayOf(
  move: Move,
  names: ReasonNames,
  around: Parameters<typeof movedWords>[1],
): Way {
  const { bed, suits, place, from } = move;
  const when = from ? ` from about ${formatAbout(from)}` : '';
  const room = place ? `${partOf(place, 'the bed')}${when}.` : 'No room for it.';
  return {
    bed,
    suits,
    ...reasonsFor(move, names),
    roomWords: [room, ...movedWords(move, around)].join(' '),
    isClosed: place === null,
    move,
  };
}

// ── No place yet ─────────────────────────────────────────────────────────────

const AMOUNT_WORDS: Record<Amount, string> = {
  little: 'a little of it',
  some: 'some of it',
  lots: 'a lot of it',
};

export function whyWords(
  { item, why, reasons, fits }: Pick<Unplaced, 'item' | 'why' | 'reasons' | 'fits'>,
  names: ReasonNames,
): string {
  switch (why) {
    case 'untried':
      return `There is room for it${fits ? ` in ${fits.bed.name}` : ''}.`;
    case 'late':
      return `It is too late to start it for ${names.year}.`;
    case 'cover':
      return 'It is grown in a greenhouse or a polytunnel, and no bed is in one.';
    case 'small':
      return 'No bed is large enough for it.';
    case 'avoid': {
      const kinds = new Set(reasons.map(({ kind }) => kind));
      return kinds.has('soil-disease')
        ? 'Every bed that it could go in has had a disease of it.'
        : 'The soil is not ready for it in any bed.';
    }
    case 'room': {
      if (reasons.length === 0) return 'There is no bed for it.';
      const full = describeReasons(reasons, names);
      return fits
        ? `${full} There is room for ${fits.plants ? `${fits.plants} of them` : AMOUNT_WORDS[fits.amount]} in ${fits.bed.name}.`
        : `${full}${item.mustHave ? '' : ' As a must it would choose before the others.'}`;
    }
  }
}
