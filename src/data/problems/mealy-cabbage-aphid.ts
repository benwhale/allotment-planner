import type { Problem } from '../../domain/types';

export default {
  id: 'mealy-cabbage-aphid',
  name: 'Mealy cabbage aphid',
  kind: 'pest',
  affects: ['brassica'],
  activeMonths: [4, 5, 6, 7, 8, 9, 10, 11],
  prevention: [
    'Look under the leaves every week from May.',
    'Clear old brassica plants in spring, before the new ones go out.',
    'Grow open flowers nearby for hoverflies.',
  ],
  signs:
    'Tight colonies of grey, floury-looking insects under the leaves and in the growing tip. Leaves go yellow and curl over them.',
  whatToDo:
    'Squash them or hose them off as soon as you see them. On small plants they can stop the tip from growing.',
  sources: ['https://www.rhs.org.uk/biodiversity/mealy-cabbage-aphid'],
} satisfies Problem;
