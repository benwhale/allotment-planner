import type { Problem } from '../../domain/types';

export default {
  id: 'winter-moth',
  name: 'Winter moth',
  kind: 'pest',
  affects: ['apple', 'pear', 'plum', 'cherry'],
  activeMonths: [10, 11, 12, 1, 2, 3, 4, 5, 6],
  riskWindows: [['10-15', '04-15']],
  prevention: [
    'Put a sticky band round the trunk and its stake in October, and keep it sticky until the middle of April.',
  ],
  signs:
    'Holes in the new leaves and blossom as the buds open, made by small green caterpillars that loop as they walk.',
  whatToDo:
    'Leave light damage, because blue tits feed the caterpillars to their chicks. Pick them off small trees.',
  sources: ['https://www.rhs.org.uk/biodiversity/winter-moth-caterpillars'],
} satisfies Problem;
