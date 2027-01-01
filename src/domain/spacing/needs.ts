/** What a support is called, and what it takes to put it up. */
import type { Crop, Support } from '../types';
import type { Fit } from './fit';
import { type SupportPiece, supportPieces } from './pieces';

type Build = Pick<Crop, 'height'>;

interface Words {
  /** To choose from: 'Double row of canes' */
  name: string;
  /** In a sentence: 'a double row of canes' */
  noun: string;
  /** The job of putting it up. */
  putUp: string;
  /** What comes with clearing the crop. A cane or a cage for each goes out with its plant anyway. */
  takeDown?: string;
  /** What to put up where it takes several of them: 'wigwams' */
  several?: string;
}

/** What is there already and stays has no jobs. */
const WORDS: Record<Exclude<Support, 'existing' | 'none'>, Words> = {
  wigwam: {
    name: 'Wigwam',
    noun: 'a wigwam',
    putUp: 'Put up a wigwam',
    takeDown: 'take down the canes',
    several: 'wigwams',
  },
  'double-row': {
    name: 'Double row of canes',
    noun: 'a double row of canes',
    putUp: 'Put up a double row of canes',
    takeDown: 'take down the canes',
    several: 'double rows of canes',
  },
  canes: {
    name: 'A cane each',
    noun: 'a cane each',
    putUp: 'Put in a cane for each',
  },
  net: {
    name: 'Net or trellis',
    noun: 'netting',
    putUp: 'Put up a net',
    takeDown: 'take down the net',
    several: 'nets',
  },
  sticks: {
    name: 'Pea sticks',
    noun: 'pea sticks',
    putUp: 'Put in pea sticks',
    takeDown: 'pull out the sticks',
  },
  arch: {
    name: 'Arch or A-frame',
    noun: 'an arch',
    putUp: 'Put up an arch or A-frame',
    takeDown: 'take down what they grew up',
    several: 'arches or A-frames',
  },
  strings: {
    name: 'Strings from above',
    noun: 'strings from above',
    putUp: 'Hang a string for each',
    takeDown: 'take down the strings',
  },
  cage: {
    name: 'A cage each',
    noun: 'a cage each',
    putUp: 'Put a cage round each',
  },
  'stakes-and-string': {
    name: 'Stakes and string',
    noun: 'stakes and string',
    putUp: 'Put stakes and string round them',
    takeDown: 'pull out the stakes',
  },
  wires: {
    name: 'Posts and wires',
    noun: 'posts and wires',
    putUp: 'Put up posts and wires',
    takeDown: 'take down the wires',
  },
};

const isPutUp = (support: Support): support is keyof typeof WORDS => support in WORDS;

/** 'Double row of canes' */
export const supportName = (support: Support): string =>
  isPutUp(support)
    ? WORDS[support].name
    : support === 'existing'
      ? 'Something that is there already'
      : 'No support';

/** What suits a crop, for a sentence: 'a double row of canes', 'a wigwam', 'netting'. */
export const supportNouns = ({ supports = [] }: Pick<Crop, 'supports'>): string[] =>
  supports.map((support) => WORDS[support].noun);

/**
 * The jobs of putting it up and taking it down, for as many `pieces` as it takes. Undefined when
 * there is nothing to put up.
 */
export function supportJobs(
  support: Support,
  pieces = 1,
): Pick<Words, 'putUp' | 'takeDown'> | undefined {
  if (!isPutUp(support)) return undefined;
  const { putUp, several, takeDown } = WORDS[support];
  return {
    putUp: several && pieces > 1 ? `Put up ${pieces} ${several}` : putUp,
    ...(takeDown && { takeDown }),
  };
}

/** Bamboo canes are sold in steps of a foot or so. Longer ones than these are hard to reach. */
const LENGTHS_CM = [60, 90, 120, 150, 180, 210, 240] as const;
const LONGEST_CM = 240;
/** A cane that is climbed stands this deep, or it goes over with the first wind. */
const IN_GROUND_CM = 30;
/** One that stands beside a plant to tie it to can be shorter than the plant. */
const caneFor = (cm: number): number => LENGTHS_CM.find((length) => length >= cm) ?? LONGEST_CM;

/** RHS on broad beans: string every 30 cm up. */
const STRING_EVERY_CM = 30;

/** What creeps when nobody holds it up, such as squash, goes up as far as one can still pick. */
const CREEPER_UP_CM = 180;
const heightOf = ({ height: { cm, needsSupport } }: Build, support: Support): number =>
  !needsSupport && isClimbed(support) ? Math.max(cm, CREEPER_UP_CM) : cm;
const isClimbed = (support: Support): boolean =>
  ['wigwam', 'double-row', 'net', 'arch'].includes(support);

const sum = (values: readonly number[]): number => values.reduce((all, value) => all + value, 0);

/** '2.4 m', or '90 cm' */
export const long = (cm: number): string =>
  cm >= 100 ? `${Math.round(cm / 10) / 10} m` : `${Math.round(cm)} cm`;

const some = (count: number, one: string, more = `${one}s`): string =>
  `${count} ${count === 1 ? one : more}`;

/** So many canes of one length. */
export interface Canes {
  count: number;
  lengthCm: number;
}

/** The canes in it, for adding up what to buy. Undefined for what takes none. */
export function supportCanes(support: Support, fit: Fit, crop: Build): Canes | undefined {
  const pieces = supportPieces(support, fit);
  const feet = sum(pieces.map((piece) => piece.feet.length));
  if (feet === 0) return undefined;
  const cm = heightOf(crop, support);
  const climbed = caneFor(cm + IN_GROUND_CM);
  if (support === 'canes') return { count: feet, lengthCm: caneFor(cm) };
  if (support === 'wigwam') return { count: feet, lengthCm: climbed };
  if (support === 'double-row')
    return { count: feet + alongTop(pieces, climbed), lengthCm: climbed };
  return undefined;
}

/** The canes that lie along the top of a double row. */
const alongTop = (pieces: readonly SupportPiece[], caneCm: number): number =>
  sum(pieces.map(({ lengthCm }) => Math.max(1, Math.ceil(lengthCm / caneCm))));

/**
 * What to have ready for it: '30 canes of 2.4 m, and 2 more to lie along the top.' Empty when there
 * is nothing to put up. How many depends on where the plants stand, so it is worked out from that.
 */
export function supportNeeds(support: Support, fit: Fit, crop: Build): string {
  const pieces = supportPieces(support, fit);
  const feet = sum(pieces.map((piece) => piece.feet.length));
  const metres = sum(pieces.map(({ lengthCm }) => lengthCm));
  if (!isPutUp(support) || feet === 0) return '';
  const cm = heightOf(crop, support);
  const [beside, climbed] = [caneFor(cm), caneFor(cm + IN_GROUND_CM)];
  const inAll = pieces.length > 1 ? ' in all' : '';
  switch (support) {
    case 'wigwam': {
      const canes = `${some(feet, 'cane')} of ${long(climbed)}`;
      // Without rings they stand in rows among another crop, and nobody knows how many wigwams that is.
      if (!fit.rings) return `${canes}, tied together at the top in groups.`;
      return `${canes}, tied together at the top${pieces.length > 1 ? `, for ${pieces.length} wigwams` : ''}.`;
    }
    case 'double-row': {
      const along = alongTop(pieces, climbed);
      const isAlone = pieces.every(({ widthCm }) => widthCm === 0);
      const posts = isAlone ? ' In one row they need a stout post at each end.' : '';
      return `${some(feet, 'cane')} of ${long(climbed)}, and ${along} more to lie along the top.${posts}`;
    }
    case 'canes':
      return `${some(feet, 'cane')} of ${long(beside)}, one for each plant.`;
    case 'net':
      return `About ${long(metres)} long${inAll} and ${long(beside)} tall, on ${some(feet, 'post')}.`;
    case 'sticks':
      return `Twiggy sticks along ${long(metres)}, about ${long(beside)} tall.`;
    case 'arch':
      return `About ${long(metres)} long${inAll && `${inAll}, for ${pieces.length} of them`}.`;
    case 'strings':
      return `${some(feet, 'string')} from a wire or a bar overhead, one for each plant.`;
    case 'cage':
      return `${some(feet, 'cage')}, one round each plant.`;
    case 'stakes-and-string':
      return `${some(feet, 'stake')} of ${long(beside)}, with string round them every ${STRING_EVERY_CM} cm up.`;
    case 'wires':
      return `${some(feet, 'post')}, with wires between them.`;
  }
}
