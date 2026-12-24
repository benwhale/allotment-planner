import type { Problem } from '../../domain/types';

export default {
  id: 'brown-rot',
  name: 'Brown rot',
  kind: 'disease',
  affects: ['apple', 'cherry', 'pear', 'plum'],
  activeMonths: [6, 7, 8, 9, 10, 11],
  trigger: 'wet-mild',
  prevention: [
    'Take down dried-up fruit when you prune.',
    'Thin plums and apples, so that they do not touch.',
    'Keep off wasps, birds and codling moth, which let it in.',
  ],
  signs:
    'Soft brown rot spreading through the fruit, with rings of cream spots. Some fruit dries up and hangs on the tree.',
  whatToDo: 'Pick off and remove every rotten fruit, on the tree and on the ground.',
  sources: ['https://www.rhs.org.uk/disease/brown-rot'],
} satisfies Problem;
