/**
 * What a dry spell does to each crop, for telling which to water first when there is not the water,
 * or the time, for all of them.
 *
 * After the RHS (https://www.rhs.org.uk/vegetables/watering, which has the fruit as well): what is
 * newly sown or planted needs steady water. Once it has settled in, water as little as you can, and
 * do it when a drought would cost the part that is eaten. What that page leaves out follows from
 * `criticalStages` in the crop's own file and the sources there. When such a time comes is worked
 * out from the crop's `milestones`.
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
  | 'cobs';

export interface CriticalTime {
  stake: AtStake;
  /** It lasts from here until the crop has been picked, or all along when this is left out. */
  from?: MilestoneKey;
  /** It begins so many days before that. */
  leadDays?: number;
  /** It is over by this milestone, and not only when the crop has been picked. */
  until?: MilestoneKey;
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
  { stake: 'spoils', crops: ['celery', 'celeriac', 'cauliflower', 'radish'] },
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
 * Crops that do without for a good while once they have settled in, besides those that need little
 * water in any case. Peas are among them until they flower, because water before that goes into
 * leaves and not pods.
 */
const HARDY: ReadonlySet<string> = new Set([
  'leek',
  'pea',
  'mangetout',
  'marrow',
  'pumpkin',
  'winter-squash',
  'rhubarb',
  'blackberry',
  'blackcurrant',
  'redcurrant',
  'gooseberry',
]);

/**
 * They need little water as well, but not that little: after two weeks without rain the RHS has
 * parsnips watered along with carrots and beetroot, or their roots split when it does come.
 */
const SPLITS: ReadonlySet<string> = new Set(['parsnip']);

const criticalOf = new Map(
  CRITICAL.flatMap(({ crops, ...time }) => crops.map((id): [string, CriticalTime] => [id, time])),
);

/** Every crop that is named above, for the test that holds them against the library. */
export const drySpells = { critical: criticalOf, hardy: HARDY, splits: SPLITS } as const;

/** When it must not run dry, if there is such a time. */
export const criticalTime = ({ id }: Pick<Crop, 'id'>): CriticalTime | undefined =>
  criticalOf.get(id);

/** Whether it can do without for a good while at any other time, once it has settled in. */
export const isHardy = ({ id, water }: Pick<Crop, 'id' | 'water'>): boolean =>
  HARDY.has(id) || (water.need === 'low' && !SPLITS.has(id));
