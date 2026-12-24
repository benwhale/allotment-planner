import type { Problem } from '../../domain/types';

export default {
  id: 'glasshouse-red-spider-mite',
  name: 'Red spider mite',
  kind: 'pest',
  affects: ['aubergine', 'chilli', 'greenhouse-cucumber', 'sweet-pepper', 'tomato-greenhouse'],
  activeMonths: [3, 4, 5, 6, 7, 8, 9, 10],
  trigger: 'heat',
  prevention: [
    'Keep the air moist and cool in hot spells.',
    'Give plants room.',
    'Clear out plants and debris in autumn, where the mites spend the winter.',
  ],
  signs:
    'Fine pale speckles on the leaves, then a dull bronze look and thin webbing. The mites under the leaves are only just visible.',
  whatToDo:
    'Mist the leaves and damp the floor often, which slows it but does not stop it. Take out the worst plants, and order the predatory mite Phytoseiulus early.',
  sources: ['https://www.rhs.org.uk/biodiversity/glasshouse-red-spider-mite'],
} satisfies Problem;
