import type { Problem } from '../../domain/types';

export default {
  id: 'blossom-end-rot',
  name: 'Blossom end rot',
  kind: 'disorder',
  affects: ['aubergine', 'chilli', 'sweet-pepper', 'tomato-greenhouse', 'tomato'],
  activeMonths: [6, 7, 8, 9, 10],
  trigger: 'dry-spell',
  prevention: [
    'Never let the soil swing between dry and soaked. In hot weather that can mean watering every day.',
    'Mulch once the soil is warm.',
    'In pots and growing bags, use the largest you can. It is rarer in the ground.',
  ],
  signs: 'A sunken dark brown or black patch at the bottom of the fruit, furthest from the stalk.',
  whatToDo: 'Pick off marked fruit and water more steadily. The next trusses should be clean.',
  sources: ['https://www.rhs.org.uk/problems/blossom-end-rot'],
} satisfies Problem;
