import type { Problem } from '../../domain/types';

export default {
  id: 'bacterial-canker',
  name: 'Bacterial canker',
  kind: 'disease',
  affects: ['cherry', 'plum'],
  activeMonths: [3, 4, 5, 6, 7, 8, 9],
  prevention: [
    'Prune only in July or August.',
    'Avoid damaging the bark.',
    "Choose a variety with some resistance, such as the plum Marjorie's Seedling.",
  ],
  signs:
    'Sunken patches of dead bark that ooze gum in spring. Leaves have small holes, as if hit by shot, and buds fail to open.',
  whatToDo:
    'In July or August, cut the branch back to clean wood and paint the cut with wound paint. Burn or bin the wood.',
  sources: ['https://www.rhs.org.uk/disease/bacterial-canker'],
} satisfies Problem;
