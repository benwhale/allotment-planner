import type { Problem } from '../../domain/types';

export default {
  id: 'codling-moth',
  name: 'Codling moth',
  kind: 'pest',
  affects: ['apple', 'pear'],
  activeMonths: [5, 6, 7, 8, 9],
  riskWindows: [['05-01', '08-15']],
  prevention: [
    'Hang a pheromone trap in early May.',
    'Water nematodes onto the trunk and the soil below it in September or October.',
    'Leave the earwigs, which eat the eggs.',
  ],
  signs:
    'A small hole in the apple, often with brown droppings, and a tunnel to the core with a pale caterpillar.',
  whatToDo:
    'Cut out the damage and eat the rest. Pick up fallen fruit every few days, so that the caterpillars go with it.',
  sources: ['https://www.rhs.org.uk/biodiversity/codling-moth'],
} satisfies Problem;
