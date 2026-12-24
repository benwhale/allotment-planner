import type { Problem } from '../../domain/types';

export default {
  id: 'plum-moth',
  name: 'Plum moth',
  kind: 'pest',
  affects: ['plum'],
  activeMonths: [5, 6, 7, 8, 9],
  riskWindows: [['05-01', '08-31']],
  prevention: [
    'Hang a pheromone trap in early May.',
    'Spray nematodes on the trunk, the branches and the soil under them in September or October.',
  ],
  signs:
    'Pink caterpillars and brown droppings inside ripening plums. The first ones ripen early and fall.',
  whatToDo: 'Cut plums open before you eat them, and clear fallen fruit at once.',
  sources: ['https://www.rhs.org.uk/biodiversity/plum-moth'],
} satisfies Problem;
