/** What can be said about each thing that is done to a bed. Only what `asks` names is needed. */
import { amendmentName } from '@/domain/reasons';
import type { Amendment, Cover, Mulch } from '@/domain/types';

export type Kind = Amendment['kind'];
export type Entry = Pick<Amendment, 'kind' | 'cover' | 'mulch' | 'ph' | 'material' | 'fresh'>;

export interface Choice {
  kind: Kind;
  label: string;
  /** Kinds that are told apart afterwards, such as forking from digging. */
  also?: readonly Kind[];
  /** What the entry means nothing without. */
  asks?: 'cover' | 'mulch' | 'ph';
}

const choice = (kind: Kind, over: Omit<Choice, 'kind' | 'label'> = {}): Choice => ({
  kind,
  label: amendmentName(kind),
  ...over,
});

/** In the order of the design: what goes on the soil, what is done to it, then what covers it. */
const all: Choice[] = [
  choice('manure'),
  choice('compost', { also: ['leafmould'] }),
  choice('mulch', { asks: 'mulch' }),
  choice('mulch-removed'),
  choice('lime'),
  choice('fertiliser'),
  choice('green-manure-sown'),
  choice('green-manure-dug-in'),
  choice('dug', { also: ['forked'] }),
  choice('weeded'),
  choice('covered', { asks: 'cover' }),
  choice('uncovered'),
  choice('ph-test', { asks: 'ph' }),
];

/** The choices that make sense now. Nothing can come off a bed that has nothing on it. */
export function choicesFor(bed: {
  cover: Cover;
  mulch: Mulch;
  hasGreenManure: boolean;
  /** Always offered, so that they can be opened again. */
  loggedToday: ReadonlySet<Kind>;
}): Choice[] {
  const makesSense: Partial<Record<Kind, boolean>> = {
    'mulch-removed': bed.mulch !== 'none',
    'green-manure-dug-in': bed.hasGreenManure,
    uncovered: bed.cover !== 'open',
  };
  return all.filter(({ kind }) => (makesSense[kind] ?? true) || bed.loggedToday.has(kind));
}

/** The kinds that a choice stands for. */
export const kindsOf = ({ kind, also = [] }: Choice): readonly Kind[] => [kind, ...also];

export const coverNames: Record<Exclude<Cover, 'open'>, string> = {
  fleece: 'Fleece',
  mesh: 'Mesh',
  cloche: 'Cloche',
  coldframe: 'Cold frame',
  polytunnel: 'Polytunnel',
  greenhouse: 'Greenhouse',
};

export const mulchNames: Record<Exclude<Mulch, 'none'>, string> = {
  compost: 'Compost',
  straw: 'Straw',
  woodchip: 'Woodchip',
  membrane: 'Membrane',
};

/** What a home test shows, from very acid to chalky. */
export const phReadings = [5, 5.5, 6, 6.5, 7, 7.5, 8];

interface Usual {
  label: string;
  /** What choosing it writes down. */
  entry: { kind: Kind; material?: string };
}

const material = (kind: Kind, label: string, words = label): Usual => ({
  label,
  entry: { kind, material: words },
});

/** The usual answers to "What was it?", so that nobody has to type with cold hands. */
export const usuals: Partial<Record<Kind, readonly Usual[]>> = {
  manure: [
    material('manure', 'Horse', 'Horse manure'),
    material('manure', 'Cow', 'Cow manure'),
    material('manure', 'Chicken', 'Chicken manure'),
  ],
  compost: [
    material('compost', 'Home-made', 'Home-made compost'),
    material('compost', 'Bought', 'Bought compost'),
    material('compost', 'Mushroom', 'Mushroom compost'),
    { label: 'Leaf mould', entry: { kind: 'leafmould' } },
  ],
  lime: [material('lime', 'Garden lime'), material('lime', 'Dolomite lime')],
  fertiliser: [
    material('fertiliser', 'Growmore'),
    material('fertiliser', 'Chicken pellets'),
    material('fertiliser', 'Blood, fish and bone'),
    material('fertiliser', 'Tomato feed'),
    material('fertiliser', 'Seaweed'),
  ],
  // Which of these it is decides what may follow it: mustard is a brassica, and clover a legume.
  'green-manure-sown': [
    material('green-manure-sown', 'Mustard'),
    material('green-manure-sown', 'Phacelia'),
    material('green-manure-sown', 'Rye'),
    material('green-manure-sown', 'Clover'),
    material('green-manure-sown', 'Vetch'),
    material('green-manure-sown', 'Field beans'),
    material('green-manure-sown', 'Buckwheat'),
  ],
  dug: [
    { label: 'Dug', entry: { kind: 'dug' } },
    { label: 'Forked over', entry: { kind: 'forked' } },
  ],
};
usuals.leafmould = usuals.compost;
usuals.forked = usuals.dug;

/** The kinds that come in barrows, bags and handfuls. */
export const hasAmount = (kind: Kind): boolean =>
  ['manure', 'compost', 'leafmould', 'lime', 'fertiliser', 'mulch'].includes(kind);

/** The kinds that are of something: 'Horse manure', 'Growmore', 'Mustard'. */
export const hasMaterial = (kind: Kind): boolean =>
  ['manure', 'compost', 'lime', 'fertiliser', 'mulch', 'green-manure-sown'].includes(kind);
