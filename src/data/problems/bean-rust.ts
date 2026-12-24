import type { Problem } from '../../domain/types';

export default {
  id: 'bean-rust',
  name: 'Bean rust',
  kind: 'disease',
  affects: ['broad-bean'],
  activeMonths: [6, 7, 8, 9],
  trigger: 'wet-mild',
  prevention: [
    'Space plants well, so that leaves dry quickly.',
    'Clear away stems after cropping, because spores last on them until next year.',
    'Do not save seed from plants that had it.',
  ],
  signs: 'Small dusty dark brown spots on leaves and stems, each with a pale ring.',
  whatToDo:
    'It usually comes too late to matter. Finish picking, then pull the plants up and bin or burn them.',
  sources: ['https://www.rhs.org.uk/disease/broad-bean-rust'],
} satisfies Problem;
