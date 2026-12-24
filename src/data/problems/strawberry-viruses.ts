import type { Problem } from '../../domain/types';

export default {
  id: 'strawberry-viruses',
  name: 'Strawberry viruses',
  kind: 'disease',
  affects: ['strawberry'],
  activeMonths: [4, 5, 6, 7, 8, 9],
  prevention: [
    'Replace plants as soon as the crop starts to fall.',
    'Do not take runners from plants that look unwell.',
    'Keep down greenfly, which spread it.',
  ],
  signs:
    'Plants stay small, with crinkled, mottled or yellow-edged leaves, and give less fruit each year.',
  whatToDo:
    'Dig up the old plants after picking and bin them. Plant new certified ones in a different bed.',
  sources: ['https://www.rhs.org.uk/disease/strawberry-viruses'],
} satisfies Problem;
