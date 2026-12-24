import type { Problem } from '../../domain/types';

export default {
  id: 'celery-leaf-spot',
  name: 'Celery leaf spot',
  kind: 'disease',
  affects: ['celeriac', 'celery'],
  activeMonths: [6, 7, 8, 9, 10],
  trigger: 'wet-mild',
  prevention: [
    'Buy fresh seed from a good supplier, because it travels on the seed.',
    'Water the soil and not the leaves.',
    'Do not grow celery or celeriac where either grew in the past few years.',
  ],
  signs:
    'Small brown spots with tiny black dots in them, on leaves and stalks, spreading in wet weather.',
  whatToDo:
    'Take off spotted leaves as soon as you see them, and do not work among the plants while they are wet.',
  soilPersistenceYears: 2,
  sources: [
    'https://www.rhs.org.uk/vegetables/celery/grow-your-own',
    'https://ipm.ucanr.edu/agriculture/celery/late-blight/',
  ],
} satisfies Problem;
