import type { Problem } from '../../domain/types';

export default {
  id: 'tomato-leaf-curl',
  name: 'Curled tomato leaves',
  kind: 'disorder',
  affects: ['tomato', 'tomato-greenhouse'],
  activeMonths: [5, 6, 7, 8, 9, 10],
  trigger: 'heat',
  prevention: [
    'Water steadily, so that the soil is never bone dry.',
    'Do not take off a lot of leaves at once in hot weather.',
    'Open the greenhouse vents and door on warm days.',
  ],
  signs:
    'Older leaves roll up at the edges and feel leathery, while the plant stays green and keeps growing.',
  whatToDo:
    'Leave it. The crop is not affected. If the new growth is narrow and twisted instead, look up weedkiller in manure.',
  sources: [
    'https://hgic.clemson.edu/factsheet/tomato-leaves-rolling/',
    'https://www.rhs.org.uk/vegetables/tomatoes/grow-your-own',
  ],
} satisfies Problem;
