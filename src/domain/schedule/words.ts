/** Crops and stages as they read inside a sentence. For dates see domain/reasons. */
import { listOf } from '../reasons/format';
import type { Crop, CropMethod, StageKey } from '../types';
import { canLiftAll, firstStage, isDugUp, isTransplanted, varietiesFor } from './crop';

const PROPER =
  /^(Brussels|French|Florence|Jerusalem|Chinese|New Zealand|Japanese|Swiss|Savoy|Welsh|Egyptian|English|Spanish|African|Mexican|Italian|Greek|Thai|Russian|Hamburg)\b/;

const UNCOUNTED =
  /(garlic|beetroot|sweetcorn|rhubarb|kohlrabi|salsify|horseradish|corn salad|borage|comfrey|tarragon|savory|balm|lavender|trefoil|fenugreek|kale|nero|spinach|lettuce|chard|celery|celeriac|rocket|asparagus|parsley|coriander|dill|chervil|fennel|broccoli|calabrese|endive|chicory|radicchio|purslane|claytonia|basil|mint|thyme|sage|rosemary|oregano|marjoram|phacelia|mustard|rye|clover|buckwheat|choi|mizuna|mangetout|chives|sprouts|tares|cosmos|calendula|cabbage greens|okra|sorrel|lovage|cress|komatsuna|tatsoi|raab)$/i;

/** A crop's name inside a sentence. 'Potato, first early' names the kind after the crop. */
function worded({ name }: Pick<Crop, 'name'>, inflect: (word: string) => string): string {
  const [, base = name, kind = ''] = /^([^(,]+?)\s*(?:[(,]\s*([^)]*)\)?)?$/.exec(name) ?? [];
  const noun = inflect(PROPER.test(base) ? base : base.charAt(0).toLowerCase() + base.slice(1));
  if (!kind) return noun;
  const words = kind.charAt(0).toLowerCase() + kind.slice(1);
  return /^(sets|seed|from|grown)/.test(words) ? `${noun} (${words})` : `${words} ${noun}`;
}

const inPlural = (word: string) =>
  UNCOUNTED.test(word) || word.endsWith('s') ? word : plural(word);

/**
 * 'Broad bean' becomes 'broad beans', and 'Garlic' stays 'garlic'. Of two in one, each is worded:
 * 'redcurrants and whitecurrants'.
 */
export const cropNoun = (crop: Pick<Crop, 'name'>): string =>
  worded(crop, (words) => words.split(' and ').map(inPlural).join(' and '));

/** A crop's name with that of its variety, as on a plant label: Leek ‘Musselburgh’. */
export function titleOf(crop: Pick<Crop, 'name'>, varietyName: string | undefined): string {
  return varietyName ? `${crop.name} ‘${varietyName}’` : crop.name;
}

/** With more names than this, a sentence is a list. */
const MOST_NAMES = 3;

/**
 * Which varieties to look for when a way of growing is for the few: 'Choose a variety that suits
 * this, such as Meteor or Douce Provence.' Null when most of them suit it.
 */
export function whichVariety(crop: Crop, method: CropMethod): string | null {
  const names = varietiesFor(crop, method)
    .slice(0, MOST_NAMES)
    .map(({ name }) => name);
  if (names.length === 0) return null;
  return `Choose a variety that suits this, such as ${listOf(names, 'or')}.`;
}

/** Families in which one plant gives one of what the crop is called. */
const ONE_EACH = new Set<Crop['glyph']>(['root', 'allium', 'leek', 'beet', 'brassica', 'salad']);

/** How many plants there are: '24 leeks', but '6 tomato plants' and '2 apple trees'. */
export function cropCount(crop: Crop, count: number): string {
  const [one, many] = [worded(crop, (word) => word), cropNoun(crop)];
  const givesOne = ONE_EACH.has(crop.glyph) && canLiftAll(crop) && one !== many;
  const plant = crop.glyph === 'tree' ? 'tree' : 'plant';
  const [single, several] = givesOne ? [one, many] : [`${one} ${plant}`, `${one} ${plant}s`];
  return `${count.toLocaleString('en-GB')} ${count === 1 ? single : several}`;
}

function plural(word: string): string {
  if (/(tomato|potato|chilli)$/.test(word)) return `${word}es`;
  if (/(s|x|ch|sh)$/.test(word)) return `${word}es`;
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`;
  if (/leaf$/.test(word)) return `${word.slice(0, -4)}leaves`;
  return `${word}s`;
}

interface HarvestWords {
  verb: string;
  doing: string;
  done: string;
}

const pick: HarvestWords = { verb: 'Pick', doing: 'picking', done: 'picked' };
const cut: HarvestWords = { verb: 'Cut', doing: 'cutting', done: 'cut' };
const pull: HarvestWords = { verb: 'Pull', doing: 'pulling', done: 'pulled' };
const lift: HarvestWords = { verb: 'Lift', doing: 'lifting', done: 'lifted' };

/** How the kitchen's share leaves the plant, where it is not simply picked. */
const HARVESTS: Partial<Record<Crop['glyph'], HarvestWords>> = {
  salad: cut,
  brassica: cut,
  herb: cut,
  flower: cut,
  asparagus: cut,
  artichoke: cut,
  rhubarb: pull,
};

export function harvestWords(crop: Crop): HarvestWords {
  if (isDugUp(crop)) return lift;
  const isWholeSquash = crop.glyph === 'cucurbit' && crop.harvest.style !== 'pick-over';
  return isWholeSquash ? cut : (HARVESTS[crop.glyph] ?? pick);
}

/** What a stage is called on a list: 'Plant out' while it is to do, and 'Planted out' once done. */
export function stageWords(
  stage: StageKey,
  crop: Crop,
  method: CropMethod,
): { todo: string; done: string } {
  const harvest = harvestWords(crop);
  switch (stage) {
    case 'sowIndoors':
      return { todo: 'Sow indoors', done: 'Sown indoors' };
    case 'sowDirect':
      return isTransplanted(method)
        ? { todo: 'Sow in a seedbed', done: 'Sown in a seedbed' }
        : { todo: 'Sow outdoors', done: 'Sown outdoors' };
    case 'prickOut':
      return { todo: 'Prick out', done: 'Pricked out' };
    case 'hardenOff':
      return { todo: 'Start hardening off', done: 'Began hardening off' };
    case 'plantOut':
      return firstStage(method) === 'plantOut'
        ? { todo: 'Plant', done: 'Planted' }
        : { todo: 'Plant out', done: 'Planted out' };
    case 'firstHarvest':
      return { todo: `Start ${harvest.doing}`, done: `First ${harvest.done}` };
    case 'lastHarvest':
      return { todo: `Finish ${harvest.doing}`, done: `Last ${harvest.done}` };
    case 'clear':
      return crop.category === 'green-manure'
        ? { todo: 'Cut down', done: 'Cut down' }
        : { todo: 'Clear the ground', done: 'Cleared' };
  }
}
