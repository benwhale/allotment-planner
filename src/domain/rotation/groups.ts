/** The rotation groups as the user sees them, and which group a crop counts as in a bed. */
import type { Crop, Family, RotationGroup } from '../types';

/** Finds a crop by id, whether it is built in or the user's own. */
export type CropLookup = (cropId: string) => Crop | undefined;

export interface GroupInfo {
  /** Shown with the group's colour (token `--rot-<group>`), so colour is never the only signal. */
  letter: string;
  /** 'Brassicas' */
  name: string;
  /** The same inside a sentence: '3 years since brassicas' */
  crops: string;
  /** What belongs in it, for a legend. */
  examples: string;
}

export const rotationGroups: Record<RotationGroup, GroupInfo> = {
  brassica: {
    letter: 'B',
    name: 'Brassicas',
    crops: 'brassicas',
    examples: 'cabbage, kale, broccoli, swede, radish',
  },
  legume: { letter: 'L', name: 'Legumes', crops: 'peas and beans', examples: 'peas and beans' },
  allium: {
    letter: 'A',
    name: 'Alliums',
    crops: 'the onion family',
    examples: 'onions, garlic, shallots, leeks',
  },
  solanaceae: {
    letter: 'S',
    name: 'Potato family',
    crops: 'the potato family',
    examples: 'potatoes and tomatoes',
  },
  umbellifer: {
    letter: 'R',
    name: 'Carrot family',
    crops: 'the carrot family',
    examples: 'carrots, parsnips, celery, parsley',
  },
  chenopod: {
    letter: 'O',
    name: 'Beet family',
    crops: 'the beet family',
    examples: 'beetroot, chard, spinach',
  },
  cucurbit: {
    letter: 'C',
    name: 'Squash family',
    crops: 'the squash family',
    examples: 'courgettes, squash, cucumbers',
  },
  flexible: {
    letter: 'F',
    name: 'Fits anywhere',
    crops: 'the same crop',
    examples: 'lettuce, sweetcorn, peppers',
  },
  perennial: {
    letter: 'P',
    name: 'Perennials',
    crops: 'perennials',
    examples: 'rhubarb, asparagus, strawberries',
  },
  'green-manure': {
    letter: 'G',
    name: 'Green manure',
    crops: 'green manure',
    examples: 'phacelia, rye, buckwheat',
  },
};

/** Families as they read inside a sentence. */
const families: Record<Family, string> = {
  brassicaceae: rotationGroups.brassica.crops,
  fabaceae: rotationGroups.legume.crops,
  amaryllidaceae: rotationGroups.allium.crops,
  solanaceae: rotationGroups.solanaceae.crops,
  apiaceae: rotationGroups.umbellifer.crops,
  amaranthaceae: rotationGroups.chenopod.crops,
  cucurbitaceae: rotationGroups.cucurbit.crops,
  asteraceae: 'the lettuce family',
  poaceae: 'sweetcorn and grasses',
  rosaceae: 'the rose family',
  lamiaceae: 'the mint family',
  polygonaceae: 'the rhubarb and buckwheat family',
  grossulariaceae: 'currants and gooseberries',
  ericaceae: 'the heather family',
  boraginaceae: 'the borage family',
  other: rotationGroups.flexible.crops,
};

/** A rotation group or botanical family as it reads inside a sentence: 'the potato family'. */
export function cropsOf(group: string): string {
  if (Object.hasOwn(rotationGroups, group)) return rotationGroups[group as RotationGroup].crops;
  if (Object.hasOwn(families, group)) return families[group as Family];
  return group;
}

/**
 * What a crop counts as for rotation. Green manures carry the diseases of the vegetables in their
 * family, so mustard is a brassica and clover a legume. The RHS says both kinds must be built into
 * the rotation (https://www.rhs.org.uk/soil-composts-mulches/green-manures).
 */
export function countsAs(crop: Pick<Crop, 'rotationGroup' | 'family'>): RotationGroup {
  if (crop.rotationGroup !== 'green-manure') return crop.rotationGroup;
  if (crop.family === 'brassicaceae') return 'brassica';
  if (crop.family === 'fabaceae') return 'legume';
  return 'green-manure';
}

const GREEN_BRASSICAS = /mustard|caliente|\bradish|\brape|\bturnips?\b|\bkale\b|brassica/i;
const GREEN_LEGUMES =
  /clover|\btares?\b|vetch|\bbeans?\b|\bpeas?\b|trefoil|lupin|fenugreek|lucerne|alfalfa|medick|sainfoin|serradella|legume/i;

/**
 * The same for a green manure that was only written in the bed's ledger ('Mustard'). A mix with any
 * brassica in it counts as one, because that is the stricter reading.
 */
export function greenManureCountsAs(material: string | undefined): {
  group: RotationGroup;
  family: Family;
} {
  if (material && GREEN_BRASSICAS.test(material)) {
    return { group: 'brassica', family: 'brassicaceae' };
  }
  if (material && GREEN_LEGUMES.test(material)) return { group: 'legume', family: 'fabaceae' };
  return { group: 'green-manure', family: 'other' };
}
