import type { Problem } from '../../domain/types';

export default {
  id: 'silver-leaf',
  name: 'Silver leaf',
  kind: 'disease',
  affects: ['cherry', 'plum', 'apple'],
  activeMonths: [9, 10, 11, 12, 1, 2, 3, 4, 5],
  riskWindows: [['09-01', '05-31']],
  prevention: [
    'Prune plums and cherries only between June and August.',
    'Support heavy branches so that they do not tear.',
  ],
  signs:
    'Leaves on one branch take on a silvery sheen, then the branch dies back. Cut wood shows a brown stain.',
  whatToDo:
    'In summer, cut the branch back to 15 cm past the last of the stain. Take the wood away and clean the saw.',
  sources: ['https://www.rhs.org.uk/disease/silver-leaf'],
} satisfies Problem;
