import type { Problem } from '../../domain/types';

export default {
  id: 'lettuce-root-aphid',
  name: 'Lettuce root aphid',
  kind: 'pest',
  affects: ['lettuce-hearting', 'lettuce-loose-leaf', 'endive', 'chicory'],
  activeMonths: [6, 7, 8, 9],
  trigger: 'dry-spell',
  prevention: [
    'Do not follow lettuce with lettuce in the same bed.',
    'Water in dry spells.',
    'Choose a variety listed as resistant to root aphid.',
  ],
  signs:
    'Lettuces wilt on warm days and stop growing. The roots are covered in white waxy powder with small yellow insects in it.',
  whatToDo:
    'Pull up the worst and bin them. Keep the others well watered, because a plant that is not thirsty copes better.',
  sources: [
    'https://www.rhs.org.uk/biodiversity/root-aphids',
    'https://ipm.ucanr.edu/agriculture/lettuce/lettuce-root-aphid/',
  ],
} satisfies Problem;
