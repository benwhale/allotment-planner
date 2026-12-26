/**
 * What a dry spell does to each crop, for telling which to water first when there is not the water,
 * or the time, for all of them.
 *
 * After the RHS (https://www.rhs.org.uk/vegetables/watering, which has the fruit as well, and its
 * page for each crop): what is newly sown or planted needs steady water. Once it has settled in,
 * water as little as you can, and do it when a drought would cost the part that is eaten. What those
 * pages leave out follows from `criticalStages` in the crop's own file and the sources there. When
 * such a time comes is worked out from the crop's `milestones`.
 */
import type { Crop, MilestoneKey } from '../../domain/types';

/** What makes water matter most at such a time. */
export type AtStake =
  | 'bolts' // it runs to seed, and that is the end of it
  | 'spoils' // stringy celery, woody radishes, a cauliflower no bigger than a button
  | 'thirsty' // it stops cropping
  | 'heads'
  | 'pods'
  | 'fruit'
  | 'tubers'
  | 'cobs'
  | 'steady'; // nothing more is known than that it needs a lot of water

/** A part of a crop's season, told by its milestones. It is over when the crop has been picked. */
export interface PartOfSeason {
  /** It lasts from here, or all along when this is left out. */
  from?: MilestoneKey;
  /** It begins so many days before that. */
  leadDays?: number;
  /** It is over by this milestone already. */
  until?: MilestoneKey;
}

export interface CriticalTime extends PartOfSeason {
  stake: AtStake;
}

const CRITICAL: readonly (CriticalTime & { crops: readonly string[] })[] = [
  {
    stake: 'bolts',
    crops: [
      'lettuce-loose-leaf',
      'lettuce-hearting',
      'endive',
      'spinach',
      'rocket',
      'mizuna',
      'pak-choi',
      'chinese-cabbage',
      'florence-fennel',
      'coriander',
      'chervil',
      'dill',
    ],
  },
  {
    stake: 'spoils',
    crops: ['celery', 'celeriac', 'cauliflower', 'radish', 'turnip', 'kohlrabi'],
  },
  { stake: 'thirsty', crops: ['courgette', 'outdoor-cucumber', 'greenhouse-cucumber'] },
  {
    stake: 'heads',
    from: 'heading',
    crops: [
      'calabrese',
      'spring-cabbage',
      'summer-cabbage',
      'red-cabbage',
      'winter-cabbage',
      'winter-cauliflower',
    ],
  },
  { stake: 'pods', from: 'first-flower', crops: ['runner-bean', 'broad-bean', 'pea', 'mangetout'] },
  {
    stake: 'fruit',
    from: 'first-flower',
    crops: [
      'tomato',
      'tomato-greenhouse',
      'aubergine',
      'sweet-pepper',
      'chilli',
      'strawberry',
      'summer-raspberry',
      'autumn-raspberry',
    ],
  },
  { stake: 'fruit', from: 'full-flower', crops: ['blueberry'] },
  // The tubers form just before the flowers open.
  {
    stake: 'tubers',
    from: 'first-flower',
    leadDays: 14,
    crops: ['potato-first-early', 'potato-second-early'],
  },
  {
    stake: 'tubers',
    from: 'first-flower',
    leadDays: 14,
    until: 'dying-back',
    crops: ['potato-maincrop'],
  },
  { stake: 'cobs', from: 'tasselling', crops: ['sweetcorn'] },
];

/**
 * Crops that do without for a good while once they have settled in. They are named one by one,
 * because a crop that needs little water in all is not always one of them: parsnips split, Jerusalem
 * artichokes stay small, and lamb's lettuce wants water at every stage.
 */
const HARDY: readonly {
  crops: readonly string[];
  /** But for a time in which they grow so much less without it that they are asked about sooner. */
  except?: PartOfSeason;
}[] = [
  { crops: ['garlic', 'onion', 'shallot', 'leek', 'asparagus', 'rhubarb', 'new-zealand-spinach'] },
  // Until they flower, which is when they cannot do without. Before that, water goes into leaves.
  { crops: ['pea', 'mangetout', 'broad-bean'] },
  { crops: ['pumpkin', 'winter-squash'], except: { from: 'first-flower', until: 'colouring' } },
  { crops: ['marrow'], except: { from: 'first-flower' } },
  { crops: ['apple', 'cherry', 'pear', 'plum'] },
  {
    crops: ['blackberry', 'blackcurrant', 'redcurrant', 'gooseberry'],
    except: { from: 'full-flower' },
  },
  { crops: ['oregano', 'rosemary', 'sage', 'thyme'] },
  { crops: ['calendula', 'cornflower', 'cosmos', 'french-marigold', 'nasturtium'] },
  {
    crops: [
      'buckwheat',
      'crimson-clover',
      'grazing-rye',
      'mustard',
      'phacelia',
      'red-clover',
      'winter-field-bean',
      'winter-tares',
    ],
  },
];

/** The growing seasons that a plant takes to settle in, for those that take more than one. */
const SETTLING_YEARS: ReadonlyMap<string, number> = new Map([
  ['apple', 3],
  ['cherry', 3],
  ['pear', 3],
  ['plum', 3],
  ['asparagus', 2],
  ['blackcurrant', 2],
  ['redcurrant', 2],
  ['gooseberry', 2],
]);

const criticalOf = new Map(
  CRITICAL.flatMap(({ crops, ...time }) => crops.map((id): [string, CriticalTime] => [id, time])),
);
const hardyOf = new Map(
  HARDY.flatMap(({ crops, ...hardy }) => crops.map((id): [string, typeof hardy] => [id, hardy])),
);

/** Every crop that is named above, for the test that holds them against the library. */
export const drySpells = {
  critical: criticalOf,
  hardy: hardyOf,
  settling: SETTLING_YEARS,
} as const;

type Named = Pick<Crop, 'id' | 'water'>;

/**
 * When it must not run dry, if there is such a time. Of a crop of the user's own nothing is known
 * but how much water it needs.
 */
export const criticalTime = ({ id, water }: Named): CriticalTime | undefined =>
  criticalOf.get(id) ??
  (water.need === 'high' && !hardyOf.has(id) ? { stake: 'steady' } : undefined);

/** Set for a crop that can do without for a good while, once it has settled in. */
export const hardiness = ({ id }: Pick<Crop, 'id'>): { except?: PartOfSeason } | undefined =>
  hardyOf.get(id);

/** How many growing seasons a plant that stays needs steady water for, after it was planted. */
export const settlingYears = ({ id }: Pick<Crop, 'id'>): number => SETTLING_YEARS.get(id) ?? 1;
