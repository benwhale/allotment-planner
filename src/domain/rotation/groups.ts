/** The rotation groups as the user sees them, and which group a crop counts as in a bed. */
import type { Crop, Family, RotationGroup } from '../types';

/** Finds a crop by id, whether it is built in or the user's own. */
export type CropLookup = (cropId: string) => Crop | undefined;

export interface GroupInfo {
  /** Shown with the group's colour (token `--rot-<group>`), so colour is never the only signal. */
  letter: string;
  /** 'Brassicas' */
  name: string;
  /** What belongs in it, for a legend. */
  examples: string;
}

export const rotationGroups: Record<RotationGroup, GroupInfo> = {
  brassica: { letter: 'B', name: 'Brassicas', examples: 'cabbage, kale, broccoli, swede, radish' },
  legume: { letter: 'L', name: 'Legumes', examples: 'peas and beans' },
  allium: { letter: 'A', name: 'Alliums', examples: 'onions, garlic, shallots, leeks' },
  solanaceae: { letter: 'S', name: 'Potato family', examples: 'potatoes and tomatoes' },
  umbellifer: {
    letter: 'R',
    name: 'Carrot family',
    examples: 'carrots, parsnips, celery, parsley',
  },
  chenopod: { letter: 'O', name: 'Beet family', examples: 'beetroot, chard, spinach' },
  cucurbit: { letter: 'C', name: 'Squash family', examples: 'courgettes, squash, cucumbers' },
  flexible: { letter: 'F', name: 'Fits anywhere', examples: 'lettuce, sweetcorn, peppers' },
  perennial: { letter: 'P', name: 'Perennials', examples: 'rhubarb, asparagus, strawberries' },
  'green-manure': { letter: 'G', name: 'Green manure', examples: 'phacelia, rye, buckwheat' },
};

const familyNames: Record<Family, string> = {
  brassicaceae: 'Brassicas',
  fabaceae: 'Legumes',
  amaryllidaceae: 'Alliums',
  solanaceae: 'Potato family',
  apiaceae: 'Carrot family',
  amaranthaceae: 'Beet family',
  cucurbitaceae: 'Squash family',
  asteraceae: 'Lettuce family',
  poaceae: 'Grasses and sweetcorn',
  rosaceae: 'Rose family',
  lamiaceae: 'Mint family',
  polygonaceae: 'Rhubarb and buckwheat family',
  grossulariaceae: 'Currant family',
  ericaceae: 'Heather family',
  boraginaceae: 'Borage family',
  other: 'Other crops',
};

/** The plain name of a rotation group or a botanical family. */
export function groupName(group: string): string {
  if (Object.hasOwn(rotationGroups, group)) return rotationGroups[group as RotationGroup].name;
  if (Object.hasOwn(familyNames, group)) return familyNames[group as Family];
  return group;
}

/**
 * What a crop counts as for rotation. Green manures carry the diseases of the vegetables in their
 * family, so mustard is a brassica and clover a legume (RHS,
 * https://www.rhs.org.uk/soil-composts-mulches/green-manures).
 */
export function countsAs(crop: Pick<Crop, 'rotationGroup' | 'family'>): RotationGroup {
  if (crop.rotationGroup !== 'green-manure') return crop.rotationGroup;
  if (crop.family === 'brassicaceae') return 'brassica';
  if (crop.family === 'fabaceae') return 'legume';
  return 'green-manure';
}

const GREEN_BRASSICAS = /mustard|fodder radish|tillage radish|\brape\b/i;
const GREEN_LEGUMES = /clover|tares?\b|vetch|field beans?|trefoil|lupin|fenugreek|\bpeas?\b/i;

/** The same for a green manure that was only written in the bed's ledger ('Mustard'). */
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
