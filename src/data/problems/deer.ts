import type { Problem } from '../../domain/types';

export default {
  id: 'deer',
  name: 'Deer',
  kind: 'pest',
  affects: [
    'brassica',
    'legume',
    'chenopod',
    'strawberry',
    'apple',
    'pear',
    'plum',
    'cherry',
    'blackcurrant',
    'summer-raspberry',
    'autumn-raspberry',
    'blackberry',
    'sweetcorn',
    'lettuce-hearting',
    'lettuce-loose-leaf',
  ],
  activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  prevention: [
    'A fence has to be 1.5 m high to stop muntjac and 1.8 m for larger deer.',
    'On an open site, cage single trees and bushes in stout wire mesh.',
  ],
  signs:
    'Leaves, buds and shoot tips stripped overnight, higher than a rabbit can reach. Woody stems are left with a ragged end, and bark may be rubbed off young trees.',
  whatToDo:
    'Cover or cage what is left first. Then cut torn shoots back to sound wood, but leave plums and cherries until summer, because winter cuts let silver leaf in.',
  sources: [
    'https://www.rhs.org.uk/biodiversity/deer',
    'https://www.rhs.org.uk/disease/silver-leaf',
  ],
} satisfies Problem;
