import type { Problem } from '../../domain/types';

export default {
  id: 'pea-moth',
  name: 'Pea moth',
  kind: 'pest',
  affects: ['pea'],
  activeMonths: [6, 7, 8],
  riskWindows: [['06-01', '07-31']],
  prevention: [
    'Cover plants with insect mesh while they flower in June and July. Peas need no insects to set pods.',
    'Sow early, or late, to miss flowering in those months.',
    'Grow mangetout, which are picked before the peas form.',
  ],
  signs: 'Small cream caterpillars with dark heads inside the pods, eating the peas.',
  whatToDo: 'Shell the peas and discard the spoiled ones. The rest are fine to eat.',
  soilPersistenceYears: 1,
  sources: ['https://www.rhs.org.uk/biodiversity/pea-moth'],
} satisfies Problem;
