import type { Problem } from '../../domain/types';

export default {
  id: 'cabbage-whitefly',
  name: 'Cabbage whitefly',
  kind: 'pest',
  affects: ['brassica'],
  activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  prevention: [
    'Clear old brassica plants before the new ones go out in spring.',
    'Cover young plants with fine insect mesh.',
    'Pick off yellowing lower leaves.',
  ],
  signs:
    'Clouds of tiny white insects when you brush the plant, scales under the leaves, and sticky or sooty patches.',
  whatToDo:
    'It looks worse than it is. Rinse the leaves with a jet of water, take off the lowest ones, and wash what you pick.',
  sources: ['https://www.rhs.org.uk/biodiversity/cabbage-whitefly'],
} satisfies Problem;
