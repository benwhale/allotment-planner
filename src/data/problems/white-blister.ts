import type { Problem } from '../../domain/types';

export default {
  id: 'white-blister',
  name: 'White blister',
  kind: 'disease',
  affects: ['brassica'],
  activeMonths: [4, 5, 6, 7, 8, 9, 10, 11],
  trigger: 'wet-mild',
  prevention: [
    'Give plants plenty of space, because it spreads in still damp air.',
    'Move brassicas to a new bed each year, and clear weeds of the same family.',
    'Choose a variety listed as resistant.',
  ],
  signs:
    'Chalky white blisters under the leaves, with pale dents on top. Broccoli heads and sprout tops may be twisted.',
  whatToDo:
    'Pick off marked leaves and bin plants that are badly hit. Leave more room between the rest.',
  sources: ['https://www.rhs.org.uk/disease/white-blister'],
} satisfies Problem;
