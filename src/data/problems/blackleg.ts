import type { Problem } from '../../domain/types';

export default {
  id: 'blackleg',
  name: 'Blackleg',
  kind: 'disease',
  affects: ['potato-maincrop', 'potato-second-early', 'potato-first-early'],
  activeMonths: [6, 7, 8],
  trigger: 'wet-mild',
  prevention: [
    'Buy certified seed potatoes and plant only firm ones.',
    'Avoid soggy ground.',
    'Lift in dry weather and store only sound tubers.',
    'Remove potatoes that come up from last year.',
  ],
  signs:
    'One or two stunted yellow plants, early on, with stems that are black and slimy at the base and pull away easily.',
  whatToDo:
    'Dig up the plant and every tuber under it, and bin them. The plants next to it are usually fine.',
  soilPersistenceYears: 2,
  sources: ['https://www.rhs.org.uk/disease/potato-blackleg'],
} satisfies Problem;
