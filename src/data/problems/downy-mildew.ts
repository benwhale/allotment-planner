import type { Problem } from '../../domain/types';

export default {
  id: 'downy-mildew',
  name: 'Downy mildew',
  kind: 'disease',
  affects: [
    'basil',
    'chard',
    'lambs-lettuce',
    'lettuce-hearting',
    'lettuce-loose-leaf',
    'mangetout',
    'pea',
    'perpetual-spinach',
    'spinach',
    'swede',
    'turnip',
    'cauliflower',
    'summer-cabbage',
    'mizuna',
  ],
  activeMonths: [4, 5, 6, 7, 8, 9, 10],
  trigger: 'wet-mild',
  prevention: [
    'Thin early and give plants room.',
    'Water in the morning, onto the soil.',
    'Open up tunnels and cloches on dry days.',
    'Choose a resistant variety where there is one, as there is of lettuce.',
  ],
  signs:
    'Yellow patches on top of the leaves, with white, grey or purple fuzz underneath, in cool wet weather.',
  whatToDo: 'Take off marked leaves and bin plants that are badly hit. Pick the rest young.',
  sources: ['https://www.rhs.org.uk/disease/downy-mildews'],
} satisfies Problem;
