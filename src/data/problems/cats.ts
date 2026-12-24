import type { Problem } from '../../domain/types';

export default {
  id: 'cats',
  name: 'Cats digging in beds',
  kind: 'pest',
  affects: [
    'umbellifer',
    'allium',
    'chenopod',
    'legume',
    'brassica',
    'lettuce-hearting',
    'lettuce-loose-leaf',
  ],
  activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  prevention: [
    'Keep seed rows watered, because cats look for dry loose soil.',
    'Lay netting or twiggy prunings over bare soil until the plants fill the space.',
  ],
  signs: 'Newly sown ground scratched up, with droppings on top or half buried.',
  whatToDo: 'Scoop up the mess with gloves on, sow the gaps again and cover the row with netting.',
  sources: ['https://www.rhs.org.uk/biodiversity/cats'],
} satisfies Problem;
