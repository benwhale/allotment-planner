/** The sketch in words: one short line in the title bar, and the whole story for a screen reader. */
import type { BedChoice } from '@/domain/grow-list/beds';
import type { Grown } from '../model/grown';
import type { Proposal } from '../model/propose';
import { amountWords, cropLabel, doneWords, listOf } from '../model/words';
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

interface Landed {
  proposal: Pick<Proposal, 'crop' | 'sowings' | 'wish'>;
  bed: { id: string; name: string };
}

/** The label of what was done, for the history: '80 leeks moved within Bed 5'. */
export function landedLabel(
  { proposal, bed }: Landed,
  before: { bed: { id: string } | null } | undefined,
): string {
  if (before?.bed?.id !== bed.id) return doneWords(proposal, bed, before?.bed ? before : undefined);
  const amount = amountWords(proposal);
  return `${amount.charAt(0).toUpperCase()}${amount.slice(1)} moved within ${bed.name}`;
}

/** The same once it is done. The name of a crop is short of its number, and the bed's of both. */
export function landedWords(
  landed: Landed,
  before: { bed: { id: string } | null } | undefined,
): Said {
  const { proposal, bed } = landed;
  const label = landedLabel(landed, before);
  const [, deed = ''] = /(planned in|moved to|moved within) /.exec(label) ?? [];
  const noun = cropLabel(proposal.crop);
  const act = deed.charAt(0).toUpperCase() + deed.slice(1);
  return say(
    `${label}.`,
    `${noun} ${deed} ${bed.name}.`,
    `${act} ${bed.name}.`,
    `${noun} ${deed.split(' ')[0]}.`,
  );
}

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

/** Which beds suit the crop in hand, best first: 'Best in Bed 4 or Bed 6. Tap a bed.' */
export function bestWords(choices: readonly Pick<BedChoice, 'bed' | 'suits' | 'isBest'>[]): string {
  if (choices.length === 0) return NO_BEDS;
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

/** Over a bed, before the finger lets go: 'Bed 4: better not. Too soon.' */
export function carriedWords(
  { bed, warnings }: Pick<BedChoice, 'bed' | 'warnings'>,
  sign: Sign,
): string {
  const words = signWords[sign];
  const [worst] = warnings;
  return fitting(
    ...(worst ? [`${bed.name}: ${words.toLowerCase()}. ${worst.title}.`] : []),
    `${bed.name}: ${words.toLowerCase()}.`,
    `${words}.`,
  );
}

/** What to do with a crop that was picked on the plot. */
export const pickedWords = ({ status }: Pick<Grown, 'status'>): string =>
  status === 'planned'
    ? 'Drag it to another bed, or choose below.'
    : 'Growing already, so it stays there.';

/** What to do with nothing in hand and nothing just done. */
export const idleWords = ({ waiting, beds }: { waiting: number; beds: number }): string => {
  if (beds === 0) return NO_BEDS;
  return waiting > 0 ? 'Pick a crop below, or tap a bed.' : 'Tap a bed to plan something for it.';
};

/** For a screen reader, when a crop is taken in hand: which beds there are for it. */
export function handWords(name: string, choices: readonly BedChoice[]): string {
  const named = (words: string, some: readonly BedChoice[]) =>
    some.length > 0 ? ` ${words} ${listOf(some.map(({ bed }) => bed.name))}.` : '';
  const { best, good, possible } = bySign(choices);
  return `${name} in hand.${named('Best in', best)}${named('Good in', good)}${named('Could work in', possible)}`;
}
