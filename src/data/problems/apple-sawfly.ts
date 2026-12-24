import type { Problem } from '../../domain/types';

export default {
  id: 'apple-sawfly',
  name: 'Apple sawfly',
  kind: 'pest',
  affects: ['apple'],
  activeMonths: [4, 5, 6],
  prevention: [
    'Clear fallen fruitlets every few days in June.',
    'Expect more on Charles Ross, James Grieve and Worcester Pearmain.',
  ],
  signs:
    'Holes with brown droppings in small apples that drop in June. Apples that stay on have a long scar like a ribbon.',
  whatToDo:
    'Pick off and bin damaged fruitlets in late May and June, before the grubs crawl into the soil.',
  sources: ['https://www.rhs.org.uk/biodiversity/apple-sawfly'],
} satisfies Problem;
