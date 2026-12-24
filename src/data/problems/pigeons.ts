import type { Problem } from '../../domain/types';

export default {
  id: 'pigeons',
  name: 'Pigeons',
  kind: 'pest',
  affects: ['brassica', 'mangetout', 'pea', 'sweet-pea', 'winter-field-bean', 'winter-tares'],
  activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  prevention: [
    'Net brassicas and peas from the day you plant or sow them.',
    'Hold the net up on hoops, because birds peck through one that touches the crop.',
    'Keep winter brassicas netted, above all in snow and hard frost.',
  ],
  signs:
    'Leaves torn to the ribs, often with only the stalks left. Droppings on and around the plants.',
  whatToDo:
    'Cover what is left with netting held clear of the leaves. Most plants grow back if the middle is whole.',
  sources: ['https://www.rhs.org.uk/biodiversity/pigeons'],
} satisfies Problem;
