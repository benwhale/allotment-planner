import type { Problem } from '../../domain/types';

export default {
  id: 'wasps',
  name: 'Wasps',
  kind: 'pest',
  affects: ['plum'],
  activeMonths: [7, 8, 9, 10],
  prevention: [
    'Pick fruit just before it is fully ripe and finish it indoors.',
    'Tie fine mesh bags round the best clusters.',
    'Leave wasps alone earlier in summer, when they feed on caterpillars and aphids.',
  ],
  signs: 'Neat holes eaten into ripe plums, pears and apples, with wasps inside.',
  whatToDo:
    'Pick ripe fruit every day and clear windfalls, watching your hands. Damaged fruit is fine for cooking.',
  sources: ['https://www.rhs.org.uk/fruit/plums/grow-your-own'],
} satisfies Problem;
