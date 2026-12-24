import type { Problem } from '../../domain/types';

export default {
  id: 'raspberry-beetle',
  name: 'Raspberry beetle',
  kind: 'pest',
  affects: ['autumn-raspberry', 'blackberry', 'summer-raspberry'],
  activeMonths: [5, 6, 7, 8],
  riskWindows: [['05-15', '07-15']],
  prevention: [
    'Hang a raspberry beetle trap when the first flowers open.',
    'Grow autumn raspberries, which mostly escape.',
    'Fork lightly round the canes in winter, so that birds can find the grubs.',
  ],
  signs: 'Dry grey patches at the stalk end of the berries, and small pale brown grubs inside.',
  whatToDo:
    'Pick over the fruit and discard the bad berries. A soak in cold salty water brings out the grubs.',
  sources: ['https://www.rhs.org.uk/biodiversity/raspberry-beetle'],
} satisfies Problem;
