import type { Problem } from '../../domain/types';

export default {
  id: 'rosemary-beetle',
  name: 'Rosemary beetle',
  kind: 'pest',
  affects: ['rosemary', 'sage', 'thyme'],
  activeMonths: [8, 9, 10, 11, 12, 1, 2, 3, 4],
  prevention: ['Check plants from late summer.', 'Clip after flowering, to keep the plant dense.'],
  signs:
    'Chewed or missing leaf tips, and shiny beetles with green and purple stripes. Grey grubs on the undersides.',
  whatToDo:
    'Hold a sheet of paper under the plant and tap the stems, then move the beetles away. A healthy plant puts up with some.',
  sources: ['https://www.rhs.org.uk/biodiversity/rosemary-beetle'],
} satisfies Problem;
