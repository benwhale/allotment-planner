import type { Problem } from '../../domain/types';

export default {
  id: 'reversion',
  name: 'Blackcurrant reversion',
  kind: 'disease',
  affects: ['blackcurrant'],
  activeMonths: [3, 4, 5, 6, 7],
  prevention: [
    'Buy certified bushes.',
    'Pick off swollen buds in winter, because the mite in them carries the virus.',
    'Choose Ben Gairn, which resists it.',
  ],
  signs:
    'A leafy bush that gives less fruit every year. The flower buds are smooth and bright instead of grey and downy.',
  whatToDo:
    'There is no cure. Dig the bush out as soon as you are sure, bin it, and plant a certified one somewhere else.',
  sources: [
    'https://fruitdisease.hutton.ac.uk/pestsdisease/blackcurrant-reversion',
    'https://www.rhs.org.uk/biodiversity/blackcurrant-big-bud-mite',
  ],
} satisfies Problem;
