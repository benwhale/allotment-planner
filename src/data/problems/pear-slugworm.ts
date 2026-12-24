import type { Problem } from '../../domain/types';

export default {
  id: 'pear-slugworm',
  name: 'Pear and cherry slugworm',
  kind: 'pest',
  affects: ['pear', 'cherry', 'plum'],
  activeMonths: [6, 7, 8, 9, 10],
  prevention: [
    'Look at the upper leaves every week or two from June, and again in August for the second brood.',
  ],
  signs:
    'The top layer of the leaf is grazed off and the rest dries up brown. Slimy black grubs like tiny slugs sit on the leaves.',
  whatToDo: 'Pick them off or wash them off with a hose. A tree in good health gets over it.',
  sources: ['https://www.rhs.org.uk/biodiversity/pear-and-cherry-slugworm'],
} satisfies Problem;
