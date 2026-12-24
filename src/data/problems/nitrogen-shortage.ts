import type { Problem } from '../../domain/types';

export default {
  id: 'nitrogen-shortage',
  name: 'Short of nitrogen',
  kind: 'disorder',
  affects: [
    'brassica',
    'allium',
    'cucurbit',
    'chenopod',
    'sweetcorn',
    'potato-maincrop',
    'celery',
    'celeriac',
    'lettuce-hearting',
    'rhubarb',
  ],
  activeMonths: [3, 4, 5, 6, 7, 8, 9],
  prevention: [
    'Spread compost or rotted manure every year.',
    'Sow a green manure on beds that would be bare in winter, because rain washes nitrogen out.',
    'Grow leafy crops where peas or beans were.',
  ],
  signs:
    'Pale yellow leaves, the oldest ones first, on thin plants that hardly grow. Common in spring and after a wet winter.',
  whatToDo:
    'Scatter chicken manure pellets round the plants, as the packet says, and water them in.',
  sources: ['https://www.rhs.org.uk/prevention-protection/nutrient-deficiencies'],
} satisfies Problem;
