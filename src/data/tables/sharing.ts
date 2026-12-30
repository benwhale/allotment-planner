/** Crops that are known to do well on the same ground, each pairing with where that is from. */

import type { MonthDay } from '../../domain/types';

/** How many go in to help. No trial has settled that, so these are our own, and on the low side. */
export interface Helping {
  /** One of them for so many plants of the main crop. */
  onePer: number;
  least: number;
  most: number;
  /** They have to go in this soon after the main crop, or by this day be in flower, to be of help. */
  withinDays?: number;
  flowersBy?: MonthDay;
}

export interface GoodTogether {
  /** Any of these is the main crop. */
  hosts: readonly string[];
  /** Any of these goes in among it. */
  guests: readonly string[];
  /** Picked before the host needs the room, or sharing the season with it. */
  how: 'quick' | 'season';
  source: string;
  /** What the guests do for the main crop, where that does not follow from how the two grow. */
  why?: string;
  /**
   * Gardeners in Britain have long done so, and no trial bears it out. It is offered after what is known
   * to help, its `why` says that it is not proven, and it counts for less in where the two go.
   */
  isTradition?: true;
  /** They are grown for the sake of the main crop, so a few are worth offering to who has that. */
  helps?: Helping;
  /** What to know before starting. */
  note?: { text: string; source: string };
}

const LETTUCE = ['lettuce-loose-leaf', 'lettuce-hearting'];

export const GOOD_TOGETHER: readonly GoodTogether[] = [
  {
    // Runner beans are left out, because they pull the sweetcorn over.
    hosts: ['sweetcorn'],
    guests: ['climbing-french-bean', 'winter-squash', 'pumpkin'],
    how: 'season',
    source: 'https://www.rhs.org.uk/advice/grow-your-own/features/three-sisters',
    note: {
      text: 'With climbing beans and squash these are the three sisters. They do best in a warm, sunny bed, and with beans to dry, because the squash soon closes the way in.',
      source: 'https://www.inkl.com/news/three-sisters-planting',
    },
  },
  {
    // Lettuce bolts in the heat, so the shade of a tall crop suits it in summer.
    hosts: ['sweetcorn', 'tomato', 'climbing-french-bean', 'runner-bean'],
    guests: LETTUCE,
    how: 'season',
    source: 'https://extension.umd.edu/resource/growing-lettuce-home-garden',
  },
  {
    hosts: ['calabrese', 'summer-sprouting-broccoli', 'brussels-sprouts'],
    guests: LETTUCE,
    how: 'quick',
    source: 'https://extension.umd.edu/resource/growing-lettuce-home-garden',
  },
  {
    hosts: ['parsnip', 'brussels-sprouts'],
    guests: ['radish', 'spinach', ...LETTUCE],
    how: 'quick',
    source: 'https://www.gardenhealth.com/advice/grow-your-own/intercropping',
  },
  {
    // These stand far apart, and take weeks to need the room.
    hosts: ['courgette', 'marrow', 'leek'],
    guests: ['radish', 'rocket', 'lettuce-loose-leaf'],
    how: 'quick',
    source: 'https://www.growveg.co.uk/guides/intercropping-vegetables-to-increase-your-harvest',
  },
  {
    hosts: ['summer-cabbage', 'red-cabbage', 'winter-cabbage', 'cauliflower', 'brussels-sprouts'],
    guests: ['spring-onion', ...LETTUCE],
    how: 'quick',
    source: 'https://www.bhaf.org.uk/content/advice/gardening-advice-a-z/gardening-terminology',
  },
  {
    // Gardeners put them by runner beans in the hope of the same, so nobody is offered them there.
    hosts: ['runner-bean'],
    guests: ['french-marigold'],
    how: 'season',
    source: 'https://www.rhs.org.uk/advice/grow-your-own/features/three-sisters',
    why: 'Their smell may help to keep aphids away.',
  },
  {
    // The whitefly trials were under glass, and the RHS advises it for tomatoes in general.
    hosts: ['tomato'],
    guests: ['french-marigold'],
    how: 'season',
    source: 'https://www.rhs.org.uk/advice/grow-your-own/features/companion-planting',
    why: 'Their smell may help to keep whitefly and aphids away.',
    helps: { onePer: 3, least: 2, most: 4, withinDays: 28 },
  },
  {
    // This only works from the start of the season.
    hosts: ['tomato-greenhouse'],
    guests: ['french-marigold'],
    how: 'season',
    source: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6396911/',
    why: 'Their smell helps to keep whitefly away.',
    helps: { onePer: 3, least: 2, most: 4, withinDays: 28 },
  },
  {
    // Tried in British gardens and allotments: about a third more fruit, by number and by weight.
    hosts: ['strawberry'],
    guests: ['borage'],
    how: 'season',
    source: 'https://doi.org/10.1111/een.12880',
    why: 'In flower with them, it brings in insects for more and better fruit.',
    helps: { onePer: 10, least: 1, most: 3, flowersBy: '06-10' },
  },
  {
    // No more fruit in a garden trial, but they like the same warmth.
    hosts: ['tomato', 'tomato-greenhouse'],
    guests: ['basil'],
    how: 'season',
    source: 'https://www.gardenersworld.com/plants/companion-planting-combinations/',
    isTradition: true,
    why: 'Traditionally grown with tomatoes, though not proven to help them.',
    helps: { onePer: 2, least: 2, most: 4, withinDays: 42 },
  },
  {
    // The RHS says that this is done in hope, and growers find blackfly on both.
    hosts: ['runner-bean', 'climbing-french-bean'],
    guests: ['nasturtium'],
    how: 'season',
    source: 'https://www.rhs.org.uk/advice/grow-your-own/features/companion-planting',
    isTradition: true,
    why: 'Traditionally grown to draw blackfly away from beans, though that is not proven.',
    helps: { onePer: 8, least: 1, most: 3, withinDays: 42 },
  },
  {
    // A trial with cabbages found no difference.
    hosts: ['brussels-sprouts', 'kale'],
    guests: ['nasturtium'],
    how: 'season',
    source: 'https://www.gardenersworld.com/plants/companion-planting-combinations/',
    isTradition: true,
    why: 'Traditionally grown to draw aphids away from the cabbage family, though that is not proven.',
    helps: { onePer: 4, least: 1, most: 3, withinDays: 42 },
  },
  {
    // For the hoverflies. Whether the crop is any better for them, nobody has shown.
    hosts: ['courgette'],
    guests: ['calendula'],
    how: 'season',
    source: 'https://www.gardenersworld.com/plants/companion-planting-combinations/',
    isTradition: true,
    why: 'Traditionally grown to bring in insects that pollinate and that eat aphids, though the gain is not proven.',
    helps: { onePer: 1, least: 2, most: 3, withinDays: 42 },
  },
  {
    // For the hoverflies again, whose young eat blackfly. It has to flower before the beans are over.
    hosts: ['broad-bean'],
    guests: ['borage'],
    how: 'season',
    source: 'https://www.gardenersworld.com/plants/companion-planting-combinations/',
    isTradition: true,
    why: 'Traditionally grown to bring in hoverflies, whose young eat blackfly, though the gain is not proven.',
    helps: { onePer: 20, least: 1, most: 2, flowersBy: '06-10' },
  },
];

/** Crops that do better side by side, each on ground of its own. */
export interface GoodNeighbours {
  crops: readonly string[];
  beside: readonly string[];
  source: string;
  why: string;
  /** As for `GoodTogether`. */
  isTradition?: true;
}

/**
 * What trials bear out for pests that there are in Britain, and then what is only tradition here. Lists
 * of companions have many more, and contradict each other: docs/research/02 §7 says what was left out.
 */
export const GOOD_NEIGHBOURS: readonly GoodNeighbours[] = [
  {
    // Fewer carrot flies while the onions were young and leafy, and no fewer once they made bulbs.
    // Others found less of a difference, so it settles only which of two like beds is better.
    crops: ['carrot'],
    beside: ['onion', 'shallot', 'spring-onion'],
    source: 'https://agris.fao.org/search/en/records/65deb2ea0f3e94b9e5d08c14',
    why: 'Young onions beside them can put carrot fly off a little. They still need their mesh',
  },
  {
    crops: ['carrot'],
    beside: ['leek'],
    source: 'https://www.gardenersworld.com/plants/companion-planting-combinations/',
    why: 'Traditionally, carrots and leeks keep off each other’s pests, though that is not proven. Both still need their mesh',
    isTradition: true,
  },
];
