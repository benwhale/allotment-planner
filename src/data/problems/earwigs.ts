import type { Problem } from '../../domain/types';

export default {
  id: 'earwigs',
  name: 'Earwigs',
  kind: 'pest',
  affects: ['dahlia'],
  activeMonths: [5, 6, 7, 8, 9],
  prevention: [
    'Accept a few, because they also eat aphids.',
    'Never clear them from fruit trees, where they do more good than harm.',
  ],
  signs: 'Ragged holes in petals and young leaves, made at night.',
  whatToDo:
    'Put an upturned pot stuffed with straw on a cane beside the plant, and empty it well away every morning.',
  sources: ['https://www.rhs.org.uk/biodiversity/earwigs'],
} satisfies Problem;
