import type { Problem } from '../../domain/types';

export default {
  id: 'chocolate-spot',
  name: 'Chocolate spot',
  kind: 'disease',
  affects: ['broad-bean', 'winter-field-bean'],
  activeMonths: [2, 3, 4, 5, 6, 7],
  trigger: 'wet-mild',
  prevention: [
    'Give each plant room and keep down the weeds.',
    'Avoid sheltered, damp corners.',
    'Clear old bean stems at the end of the season.',
  ],
  signs:
    'Dark brown spots on leaves, stems and pods. In long wet spells they join up and the leaf goes black.',
  whatToDo: 'Remove the worst leaves and let air through the row. Most plants still crop.',
  sources: ['https://www.rhs.org.uk/disease/broad-bean-chocolate-spot'],
} satisfies Problem;
