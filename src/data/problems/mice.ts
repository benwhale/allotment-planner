import type { Problem } from '../../domain/types';

export default {
  id: 'mice',
  name: 'Mice and voles',
  kind: 'pest',
  affects: [
    'broad-bean',
    'climbing-french-bean',
    'dwarf-french-bean',
    'mangetout',
    'pea',
    'sweet-pea',
    'sweetcorn',
    'winter-field-bean',
  ],
  activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  riskWindows: [
    ['01-15', '04-30'],
    ['10-01', '12-15'],
  ],
  prevention: [
    'Start early peas and beans indoors in pots or guttering.',
    'Set humane or snap traps under cover before sowing.',
    'Clear long grass and piles of weeds beside the bed.',
  ],
  signs:
    'Rows of peas or beans that never come up, with small holes where the seed was. Sweetcorn cobs gnawed near the ground.',
  whatToDo:
    'Sow again in pots or guttering under cover, off the ground, and plant out once the seed is used up.',
  sources: ['https://www.rhs.org.uk/biodiversity/mice-and-voles'],
} satisfies Problem;
