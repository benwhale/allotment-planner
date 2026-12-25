import type { Problem } from '../../domain/types';

export default {
  id: 'forked-roots',
  name: 'Forked roots',
  kind: 'disorder',
  affects: ['carrot', 'parsnip'],
  activeMonths: [7, 8, 9, 10, 11, 12],
  prevention: [
    'Spread fine compost over the bed in winter, take out any stones, and sow into it.',
    'Do not sow in ground that was manured in the last few months.',
    'On stony or heavy soil, grow short or round varieties.',
    'Sow where they are to grow, and do not move seedlings.',
  ],
  signs: 'Roots that split into two or more legs.',
  whatToDo: 'Eat them. They taste the same.',
  sources: [
    'https://www.rhs.org.uk/vegetables/carrots/grow-your-own',
    'https://www.rhs.org.uk/vegetables/parsnips/grow-your-own',
  ],
} satisfies Problem;
