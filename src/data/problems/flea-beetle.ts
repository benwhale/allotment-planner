import type { Problem } from '../../domain/types';

export default {
  id: 'flea-beetle',
  name: 'Flea beetle',
  kind: 'pest',
  affects: ['brassica', 'mustard'],
  activeMonths: [4, 5, 6, 7, 8, 9],
  riskWindows: [['04-15', '08-31']],
  trigger: 'dry-spell',
  prevention: [
    'Cover with fine insect mesh from the day you sow.',
    'Keep the seedbed moist in dry spells.',
    'Sow rocket and oriental leaves after midsummer, when there is less of it.',
  ],
  signs:
    'Many small round holes in the leaves of seedlings. Tiny shiny beetles jump when you touch the plant.',
  whatToDo:
    'Water well and keep the plants growing. Larger plants shrug it off, and the leaves are safe to eat.',
  sources: [
    'https://www.rhs.org.uk/biodiversity/flea-beetles-on-brassicas-and-allied-plants',
    'https://www.rhs.org.uk/vegetables/rocket/grow-your-own',
  ],
} satisfies Problem;
