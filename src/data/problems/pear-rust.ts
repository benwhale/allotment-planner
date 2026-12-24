import type { Problem } from '../../domain/types';

export default {
  id: 'pear-rust',
  name: 'Pear rust',
  kind: 'disease',
  affects: ['pear'],
  activeMonths: [6, 7, 8, 9, 10],
  prevention: [
    'Prune out any sunken patches on the branches.',
    'It spends the winter on ornamental junipers, so look for swollen orange patches on any nearby.',
  ],
  signs:
    'Bright orange spots on top of the leaves in summer, with brown lumps under them by autumn.',
  whatToDo: 'Pick off marked leaves if there are only a few. The tree usually crops as normal.',
  sources: ['https://www.rhs.org.uk/disease/pear-rust'],
} satisfies Problem;
