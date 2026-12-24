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
    'Spray nematodes onto the trunk, the branches and the soil below in September or October.',
    'Make room for birds, wasps and ground beetles, which eat them.',
  ],
  signs:
    'A small hole in the apple, often with brown droppings, and a tunnel to the core with a pale caterpillar.',
  whatToDo:
    'Cut out the damage and eat the rest. Most years only some of the crop is hit, so a few holes are nothing to act on.',
  sources: ['https://www.rhs.org.uk/biodiversity/codling-moth'],
} satisfies Problem;
