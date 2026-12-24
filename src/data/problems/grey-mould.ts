import type { Problem } from '../../domain/types';

export default {
  id: 'grey-mould',
  name: 'Grey mould',
  kind: 'disease',
  affects: [
    'aubergine',
    'autumn-raspberry',
    'basil',
    'blackberry',
    'chicory',
    'chilli',
    'climbing-french-bean',
    'dahlia',
    'dwarf-french-bean',
    'endive',
    'french-marigold',
    'greenhouse-cucumber',
    'strawberry',
    'summer-raspberry',
    'sunflower',
    'sweet-pepper',
    'tomato-greenhouse',
    'zinnia',
  ],
  activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  trigger: 'wet-mild',
  prevention: [
    'Give plants space, and open greenhouse vents.',
    'Clear dead leaves and fallen fruit.',
    'Put straw under strawberries.',
    'Water in the morning, onto the soil.',
  ],
  signs:
    'Fluffy grey mould on fruit, flowers or damaged leaves, with a puff of dust when you touch it.',
  whatToDo:
    'Take off everything affected, gently and into a bag, so that the spores do not spread.',
  sources: ['https://www.rhs.org.uk/disease/grey-mould'],
} satisfies Problem;
