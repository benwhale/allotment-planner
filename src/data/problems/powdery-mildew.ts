import type { Problem } from '../../domain/types';

export default {
  id: 'powdery-mildew',
  name: 'Powdery mildew',
  kind: 'disease',
  affects: [
    'cucurbit',
    'apple',
    'blackcurrant',
    'blueberry',
    'borage',
    'brussels-sprouts',
    'calendula',
    'cornflower',
    'dahlia',
    'gooseberry',
    'mangetout',
    'mint',
    'pea',
    'sage',
    'swede',
    'sweet-pea',
    'turnip',
    'zinnia',
  ],
  activeMonths: [5, 6, 7, 8, 9, 10],
  trigger: 'dry-spell',
  prevention: [
    'Keep the soil moist, and mulch.',
    'Give plants space and air.',
    'Clear away affected leaves in autumn.',
    'Choose resistant varieties.',
  ],
  signs: 'White dust on the leaves, starting with the oldest ones, usually when the soil is dry.',
  whatToDo:
    'Take off the worst leaves and give the roots a good soak. On courgettes and squashes in September it is normal and needs nothing.',
  sources: ['https://www.rhs.org.uk/disease/powdery-mildews'],
} satisfies Problem;
