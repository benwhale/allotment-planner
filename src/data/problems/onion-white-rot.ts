import type { Problem } from '../../domain/types';

export default {
  id: 'onion-white-rot',
  name: 'Onion white rot',
  kind: 'disease',
  affects: ['allium', 'chives'],
  activeMonths: [6, 7, 8, 9],
  prevention: [
    'Buy clean sets and garlic from a good supplier.',
    'Clean soil off boots and tools between beds, above all between plots.',
    'Never take in plants with soil on their roots from another plot.',
  ],
  signs:
    'Leaves yellow and wilt, and plants come loose in the soil. White fluff at the base of the bulb, dotted with black specks like poppy seeds.',
  whatToDo:
    'Lift every affected plant with the soil round it and bin it. Do not compost it. Grow no onions, garlic or leeks in that bed again if you can help it.',
  soilPersistenceYears: 15,
  sources: ['https://www.rhs.org.uk/disease/onion-white-rot'],
} satisfies Problem;
