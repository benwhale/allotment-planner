import type { Problem } from '../../domain/types';

export default {
  id: 'spotted-wing-drosophila',
  name: 'Spotted wing drosophila',
  kind: 'pest',
  affects: [
    'autumn-raspberry',
    'blackberry',
    'blackcurrant',
    'blueberry',
    'cherry',
    'gooseberry',
    'redcurrant',
    'summer-raspberry',
    'strawberry',
    'plum',
  ],
  activeMonths: [6, 7, 8, 9, 10, 11],
  riskWindows: [['07-01', '10-31']],
  prevention: [
    'Pick as soon as fruit is ripe, and leave none on the plant or the ground.',
    'Cover with very fine mesh, with holes smaller than 1 mm, once the fruit has set.',
    'Keep bushes open and airy.',
  ],
  signs:
    'Ripening fruit with pinprick holes that collapses within a day or two, with tiny white maggots inside.',
  whatToDo:
    'Pick every ripe fruit each day and chill it at once. Seal spoiled fruit in a bag and bin it. Never compost it.',
  sources: ['https://www.rhs.org.uk/biodiversity/spotted-wing-drosophila'],
} satisfies Problem;
