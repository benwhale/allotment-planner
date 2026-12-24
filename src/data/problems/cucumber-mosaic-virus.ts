import type { Problem } from '../../domain/types';

export default {
  id: 'cucumber-mosaic-virus',
  name: 'Cucumber mosaic virus',
  kind: 'disease',
  affects: ['cucurbit', 'spinach', 'celery', 'lettuce-hearting'],
  activeMonths: [5, 6, 7, 8, 9],
  prevention: [
    'Choose a resistant variety, such as the courgettes Defender and Supremo.',
    'Keep down aphids and weeds, which carry it.',
  ],
  signs:
    'Leaves mottled yellow, small and twisted. The plant is stunted and the fruit is bumpy or pitted.',
  whatToDo:
    'Pull the plant up and bin it. Wash your hands and knife before you touch another one. There is no cure.',
  sources: ['https://www.rhs.org.uk/disease/cucumber-mosaic-virus'],
} satisfies Problem;
