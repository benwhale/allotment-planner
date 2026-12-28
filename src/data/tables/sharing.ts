/** Crops that are known to do well on the same ground, each pairing with where that is from. */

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
    // Crops that start slowly, or stand far apart. Radishes are out before these need the room.
    hosts: [
      'courgette',
      'marrow',
      'pumpkin',
      'winter-squash',
      'sweetcorn',
      'parsnip',
      'leek',
      'celeriac',
      'kale',
      'cavolo-nero',
      'purple-sprouting-broccoli',
      'winter-cabbage',
      'brussels-sprouts',
    ],
    guests: ['radish', 'rocket', 'spinach', 'pak-choi', ...LETTUCE],
    how: 'quick',
    source: 'https://blog.stihl.co.uk/5-cropping-techniques-for-growing-vegetables/',
  },
  {
    hosts: ['summer-cabbage', 'red-cabbage', 'winter-cabbage', 'cauliflower', 'brussels-sprouts'],
    guests: ['spring-onion', ...LETTUCE],
    how: 'quick',
    source: 'https://www.bhaf.org.uk/content/advice/gardening-advice-a-z/gardening-terminology',
  },
  {
    hosts: ['tomato', 'runner-bean'],
    guests: ['french-marigold'],
    how: 'season',
    source: 'https://www.rhs.org.uk/advice/grow-your-own/features/three-sisters',
    why: 'Their smell helps to keep aphids away.',
  },
  {
    // This only works from the start of the season.
    hosts: ['tomato-greenhouse'],
    guests: ['french-marigold'],
    how: 'season',
    source: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6396911/',
    why: 'Their smell helps to keep whitefly away.',
  },
];
