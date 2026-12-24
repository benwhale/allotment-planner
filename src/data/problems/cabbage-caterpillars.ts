import type { Problem } from '../../domain/types';

export default {
  id: 'cabbage-caterpillars',
  name: 'Cabbage caterpillars',
  kind: 'pest',
  affects: ['brassica', 'nasturtium'],
  activeMonths: [5, 6, 7, 8, 9, 10],
  riskWindows: [['05-01', '10-31']],
  prevention: [
    'Cover with fine netting or insect mesh from planting until October.',
    'Hold it clear of the leaves, because butterflies lay eggs through anything that touches.',
    'Check inside the cover now and then for any that got in.',
  ],
  signs:
    'Holes in the leaves, droppings, and green or yellow and black caterpillars, on the undersides and deep in the heart. Yellow eggs in clusters under the leaves.',
  whatToDo:
    'Turn over every leaf, rub off the eggs and pick off the caterpillars. Look again every few days while white butterflies are about.',
  sources: ['https://www.rhs.org.uk/biodiversity/cabbage-caterpillars'],
} satisfies Problem;
