import type { Problem } from '../../domain/types';

export default {
  id: 'gooseberry-sawfly',
  name: 'Gooseberry sawfly',
  kind: 'pest',
  affects: ['blackcurrant', 'gooseberry', 'redcurrant'],
  activeMonths: [4, 5, 6, 7, 8, 9],
  riskWindows: [['04-15', '09-15']],
  prevention: [
    'Look under the lowest leaves every week from mid April.',
    'Prune to an open centre, so that you can see in.',
  ],
  signs:
    'Leaves stripped to the veins in days, starting low in the middle of the bush. Pale green grubs with black dots.',
  whatToDo:
    'Pick the grubs off by hand, starting in the middle of the bush. Look again a month later, because there can be three broods.',
  sources: ['https://www.rhs.org.uk/biodiversity/gooseberry-sawfly'],
} satisfies Problem;
