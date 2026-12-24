import type { Problem } from '../../domain/types';

export default {
  id: 'clubroot',
  name: 'Clubroot',
  kind: 'disease',
  affects: ['brassica', 'mustard'],
  activeMonths: [6, 7, 8, 9, 10, 11],
  prevention: [
    'Lime acid soil to about pH 7 the autumn before.',
    'Raise plants in clean compost in pots of at least 9 cm, so that they go out with a head start.',
    'Choose resistant varieties where the bed has had it.',
    'Improve drainage, and never accept plants with soil from another plot.',
  ],
  signs:
    'Plants stay small and wilt in sun, and the leaves may turn purple. The roots are swollen and knobbly, without the holes that maggots leave.',
  whatToDo:
    'Lift the plant with all its roots and bin it. Do not compost it. Clean your boots and tools before you go to another bed.',
  soilPersistenceYears: 20,
  sources: ['https://www.rhs.org.uk/disease/club-root'],
} satisfies Problem;
