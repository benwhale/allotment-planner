import type { Problem } from '../../domain/types';

export default {
  id: 'apple-scab',
  name: 'Apple and pear scab',
  kind: 'disease',
  affects: ['apple', 'pear'],
  activeMonths: [4, 5, 6, 7, 8, 9, 10],
  trigger: 'wet-mild',
  prevention: [
    'Cut out blistered twigs when you prune, because it winters on them.',
    'Clear fallen leaves and marked fruit, where it winters too.',
    'Choose a variety that resists it, such as Discovery or Charles Ross.',
  ],
  signs:
    'Olive-green to brown blotches on the leaves, and dark corky spots on the fruit, which may crack.',
  whatToDo: 'Peel and eat the fruit. Fruit that has cracked will not store.',
  sources: ['https://www.rhs.org.uk/disease/apple-and-pear-scab'],
} satisfies Problem;
