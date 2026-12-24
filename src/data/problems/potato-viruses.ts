import type { Problem } from '../../domain/types';

export default {
  id: 'potato-viruses',
  name: 'Potato viruses',
  kind: 'disease',
  affects: ['potato-first-early', 'potato-second-early', 'potato-maincrop'],
  activeMonths: [5, 6, 7, 8, 9],
  prevention: [
    'Buy certified seed potatoes each year rather than saving your own.',
    'Dig up potatoes that come up from last year.',
  ],
  signs:
    'Leaves mottled, crinkled or rolled upwards, on plants that stay small and give few tubers.',
  whatToDo:
    'There is no cure. Dig up the worst plants and bin them, wash your hands and tools, and never save the tubers for seed.',
  sources: [
    'https://www.rhs.org.uk/disease/plant-viruses',
    'https://www.rhs.org.uk/vegetables/potatoes/grow-your-own',
  ],
} satisfies Problem;
