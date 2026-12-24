import type { Problem } from '../../domain/types';

export default {
  id: 'glasshouse-whitefly',
  name: 'Greenhouse whitefly',
  kind: 'pest',
  affects: ['aubergine', 'chilli', 'greenhouse-cucumber', 'sweet-pepper', 'tomato-greenhouse'],
  activeMonths: [3, 4, 5, 6, 7, 8, 9, 10],
  prevention: [
    'Look under the leaves of every plant you bring in.',
    'Clear and clean the greenhouse in winter.',
    'Grow French marigolds among the tomatoes from the start.',
  ],
  signs:
    'Tiny white flies rise when you touch the plant. The leaves are sticky and may turn sooty.',
  whatToDo:
    'Hang yellow sticky traps to catch the adults. Order the parasitic wasp Encarsia while numbers are still low, and take the traps down when it arrives.',
  sources: [
    'https://www.rhs.org.uk/biodiversity/glasshouse-whitefly',
    'https://doi.org/10.1371/journal.pone.0213071',
  ],
} satisfies Problem;
