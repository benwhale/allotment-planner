import type { Problem } from '../../domain/types';

export default {
  id: 'bean-seed-fly',
  name: 'Bean seed fly',
  kind: 'pest',
  affects: ['dwarf-french-bean', 'climbing-french-bean', 'runner-bean'],
  activeMonths: [4, 5, 6, 7, 8],
  prevention: [
    'Wait for warm soil, so that seed comes up fast.',
    'Spread manure or compost the autumn before. The flies come to ground where it is fresh.',
    'Cover the row with fleece or insect mesh until plants are up.',
  ],
  signs:
    'Beans that never come up, or come up twisted with no growing tip. Small white maggots in the seed.',
  whatToDo: 'Sow again in pots under cover, and plant out when the first true leaves have opened.',
  sources: ['https://www.rhs.org.uk/biodiversity/bean-seed-fly'],
} satisfies Problem;
