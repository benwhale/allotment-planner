import type { Problem } from '../../domain/types';

export default {
  id: 'poor-pollination',
  name: 'Poor pollination',
  kind: 'disorder',
  affects: ['cucurbit', 'runner-bean', 'sweetcorn'],
  activeMonths: [5, 6, 7, 8, 9],
  prevention: [
    'Grow flowers for bees nearby.',
    'Plant sweetcorn in a block and not in a row.',
    'Water beans well while they flower.',
    'Take covers off squashes and runner beans once they flower.',
  ],
  signs:
    'Small courgettes and squashes that turn yellow and rot at the tip. Bean flowers that drop. Sweetcorn cobs with gaps.',
  whatToDo:
    'It usually puts itself right in warmer weather. For squashes, push a male flower into the female ones, which have a small fruit behind them.',
  sources: [
    'https://www.rhs.org.uk/vegetables/courgettes/grow-your-own',
    'https://www.rhs.org.uk/vegetables/sweetcorn/grow-your-own',
    'https://www.rhs.org.uk/vegetables/runner-beans/grow-your-own',
  ],
} satisfies Problem;
