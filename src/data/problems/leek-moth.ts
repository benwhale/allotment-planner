import type { Problem } from '../../domain/types';

export default {
  id: 'leek-moth',
  name: 'Leek moth',
  kind: 'pest',
  affects: ['allium'],
  activeMonths: [4, 5, 6, 7, 8, 9, 10],
  riskWindows: [['04-15', '10-31']],
  prevention: [
    'Keep the crop under fine insect mesh from planting to October.',
    'Move leeks and onions to a new bed each year.',
    'Clear plant remains after harvest.',
  ],
  signs:
    'White patches and tunnels in the leaves, and small caterpillars in the heart. Young plants may rot.',
  whatToDo:
    'Squash the caterpillars, and the white net-like cocoons on the leaves. Pull up young plants that have rotted.',
  sources: ['https://www.rhs.org.uk/biodiversity/leek-moth'],
} satisfies Problem;
