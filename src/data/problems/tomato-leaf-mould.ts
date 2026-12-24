import type { Problem } from '../../domain/types';

export default {
  id: 'tomato-leaf-mould',
  name: 'Tomato leaf mould',
  kind: 'disease',
  affects: ['tomato-greenhouse'],
  activeMonths: [4, 5, 6, 7, 8, 9],
  trigger: 'wet-mild',
  prevention: [
    'Keep the greenhouse airy and take off lower leaves as the fruit ripens.',
    'Water the soil in the morning, never the leaves.',
    'Choose a resistant variety, such as Shirley.',
  ],
  signs:
    'Yellow patches on top of the leaves, with olive or grey-brown mould under each one. It starts on the lowest leaves.',
  whatToDo:
    'Take off marked leaves and open the vents. Clear and wash down the greenhouse in autumn.',
  sources: ['https://www.rhs.org.uk/disease/tomato-leaf-mould'],
} satisfies Problem;
