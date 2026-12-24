import type { Problem } from '../../domain/types';

export default {
  id: 'allium-leaf-miner',
  name: 'Allium leaf miner',
  kind: 'pest',
  affects: ['allium', 'chives'],
  activeMonths: [3, 4, 5, 6, 9, 10, 11],
  riskWindows: [
    ['03-01', '04-30'],
    ['09-01', '11-30'],
  ],
  prevention: [
    'Cover with fine insect mesh in March and April, and again from September to November.',
    'Only cover ground that did not grow onions, garlic or leeks last year, or the flies hatch inside.',
    'Plant leeks out after April.',
  ],
  signs:
    'Lines of white dots on the leaves, then twisted growth. Small maggots or brown pupae between the layers, followed by rot.',
  whatToDo:
    'Peel off the damaged layers and use what is sound. Bin the peelings and any rotting plants.',
  soilPersistenceYears: 1,
  sources: ['https://www.rhs.org.uk/biodiversity/allium-leaf-miner'],
} satisfies Problem;
