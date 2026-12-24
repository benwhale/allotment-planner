import type { Problem } from '../../domain/types';

export default {
  id: 'cutworms',
  name: 'Cutworms',
  kind: 'pest',
  affects: [
    'brassica',
    'lettuce-hearting',
    'lettuce-loose-leaf',
    'leek',
    'carrot',
    'beetroot',
    'celery',
    'potato-maincrop',
    'strawberry',
  ],
  activeMonths: [4, 5, 6, 7, 8, 9, 10],
  prevention: [
    'Weed and clear a bed a few weeks before you plant. The moths lay among thick growth.',
    'Expect more of them where grass has just been dug up.',
    'Plant out sturdy plants with thick stems.',
  ],
  signs:
    'Young plants cut through at soil level overnight. Fat brown or grey caterpillars curl up in the soil close by.',
  whatToDo:
    'Scratch about in the soil round the plant, find the caterpillar and take it away. It will move on to the next plant if you leave it.',
  sources: ['https://www.rhs.org.uk/biodiversity/cutworms'],
} satisfies Problem;
