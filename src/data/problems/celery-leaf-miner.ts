import type { Problem } from '../../domain/types';

export default {
  id: 'celery-leaf-miner',
  name: 'Celery leaf miner',
  kind: 'pest',
  affects: ['umbellifer'],
  activeMonths: [5, 6, 7, 8, 9, 10],
  riskWindows: [['05-01', '09-30']],
  prevention: [
    'Cover with insect mesh from planting, on ground that did not grow this family last year.',
    'Check plants every week from May.',
  ],
  signs:
    'Pale blotches in the leaves that dry up and turn brown and papery, with small grubs inside.',
  whatToDo:
    'Pinch the blotches to squash the grubs, or take off the leaf. Feed and water to help the plant recover.',
  soilPersistenceYears: 1,
  sources: ['https://www.rhs.org.uk/biodiversity/celery-leaf-mining-fly'],
} satisfies Problem;
