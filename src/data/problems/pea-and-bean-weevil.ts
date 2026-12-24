import type { Problem } from '../../domain/types';

export default {
  id: 'pea-and-bean-weevil',
  name: 'Pea and bean weevil',
  kind: 'pest',
  affects: ['broad-bean', 'crimson-clover', 'mangetout', 'pea', 'red-clover', 'winter-tares'],
  activeMonths: [4, 5, 6, 7],
  prevention: [
    'Cover small seedlings with fleece in a cold spring, when they cannot outgrow it.',
    'Water in dry spells, so that plants keep growing.',
  ],
  signs: 'Neat U-shaped notches all round the edges of the leaves.',
  whatToDo: 'Leave it. Plants that are growing well are not held back.',
  sources: ['https://www.rhs.org.uk/biodiversity/pea-and-bean-weevils'],
} satisfies Problem;
