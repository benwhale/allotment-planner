import type { Problem } from '../../domain/types';

export default {
  id: 'bean-seed-beetle',
  name: 'Bean seed beetle',
  kind: 'pest',
  affects: ['broad-bean', 'winter-field-bean'],
  activeMonths: [3, 4, 5, 6, 7, 8],
  prevention: [
    'Pick and eat the beans young, before it shows.',
    'Buy fresh seed if you want none of it.',
  ],
  signs: 'Neat round holes, about 1 mm across, in the dried broad beans you saved.',
  whatToDo: 'Sow them anyway. Most still come up, because the grub leaves the part that grows.',
  sources: ['https://www.rhs.org.uk/biodiversity/broad-bean-seed-beetle'],
} satisfies Problem;
