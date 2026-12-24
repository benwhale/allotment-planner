import type { Problem } from '../../domain/types';

export default {
  id: 'apple-canker',
  name: 'Apple canker',
  kind: 'disease',
  affects: ['apple', 'pear'],
  activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  prevention: [
    'Improve drainage, and lime the soil if it is acid. It is worst on wet heavy ground.',
    'Choose a variety with some resistance, such as Katy or Newton Wonder.',
  ],
  signs:
    'Sunken, cracked patches of dead bark, often in rings, with the branch swollen round them. The branch above may die.',
  whatToDo:
    'Cut off small branches well below the patch. On a large one, pare away all the brown bark until you reach green. Paint the cut with wound paint at once.',
  sources: ['https://www.rhs.org.uk/disease/apple-canker'],
} satisfies Problem;
