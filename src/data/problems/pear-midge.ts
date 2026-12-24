import type { Problem } from '../../domain/types';

export default {
  id: 'pear-midge',
  name: 'Pear midge',
  kind: 'pest',
  affects: ['pear'],
  activeMonths: [4, 5, 6],
  riskWindows: [['04-01', '05-31']],
  prevention: [
    'Clear fallen fruitlets every day or two.',
    'Hoe lightly under the tree in June to bring the grubs up for birds.',
  ],
  signs:
    'Tiny pears swell too fast, turn black from the flower end and drop in June, with small maggots inside.',
  whatToDo: 'Pick off black fruitlets in May, before the maggots drop to the soil.',
  sources: ['https://www.rhs.org.uk/biodiversity/pear-midge'],
} satisfies Problem;
