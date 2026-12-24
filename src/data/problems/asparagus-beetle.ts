import type { Problem } from '../../domain/types';

export default {
  id: 'asparagus-beetle',
  name: 'Asparagus beetle',
  kind: 'pest',
  affects: ['asparagus'],
  activeMonths: [5, 6, 7, 8, 9],
  riskWindows: [['05-01', '09-15']],
  prevention: [
    'Look over the bed every few days from late April.',
    'Cut down and remove the old stems in autumn, where the beetles hide.',
  ],
  signs:
    'Spears bent or chewed on one side, with rows of black eggs. Later the ferny leaves are stripped by small grey grubs.',
  whatToDo:
    'Pick off the black and yellow beetles and the grubs, and wipe the eggs off the spears.',
  sources: ['https://www.rhs.org.uk/biodiversity/asparagus-beetle'],
} satisfies Problem;
