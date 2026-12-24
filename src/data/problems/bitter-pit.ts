import type { Problem } from '../../domain/types';

export default {
  id: 'bitter-pit',
  name: 'Bitter pit',
  kind: 'disorder',
  affects: ['apple'],
  activeMonths: [8, 9, 10, 11, 12],
  trigger: 'dry-spell',
  prevention: [
    'Water young trees in dry spells, and mulch in spring.',
    'Do not overfeed with high-nitrogen or high-potash feeds.',
    'Watch Bramleys and other large apples most closely.',
  ],
  signs:
    'Small sunken brown pits in the skin, with dry brown flecks underneath. It often appears in store.',
  whatToDo: 'Peel and use the apples soon. Badly pitted ones taste bitter.',
  sources: ['https://www.rhs.org.uk/problems/bitter-pit-in-apples'],
} satisfies Problem;
