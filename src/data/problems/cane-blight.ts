import type { Problem } from '../../domain/types';

export default {
  id: 'cane-blight',
  name: 'Raspberry cane and spur blight',
  kind: 'disease',
  affects: ['summer-raspberry', 'autumn-raspberry'],
  activeMonths: [5, 6, 7, 8, 9, 10, 11],
  trigger: 'wet-mild',
  prevention: [
    'Thin new canes in spring, so that air moves between them.',
    'Prune on a dry day, and do not nick the canes you keep.',
    'Plant new canes in fresh ground, not in an old raspberry bed.',
    'Choose a variety with some resistance, such as Glen Moy or Leo.',
  ],
  signs:
    'Fruiting canes wither and die in summer, brittle and dark at the base. Or purple patches round the buds of new canes in late summer.',
  whatToDo: 'Cut bad canes out below soil level and bin them. Clean the secateurs between cuts.',
  sources: [
    'https://www.rhs.org.uk/disease/raspberry-cane-blight',
    'https://www.rhs.org.uk/disease/raspberry-spur-blight',
  ],
} satisfies Problem;
