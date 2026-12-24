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
    'Make room for birds, hedgehogs and ground beetles, which eat them.',
  ],
  signs: 'Dry grey patches at the stalk end of the berries, and small pale brown grubs inside.',
  whatToDo:
    'Pick over the fruit and discard the bad berries. Only a small part of the crop is usually hit, and later berries less.',
  sources: ['https://www.rhs.org.uk/biodiversity/raspberry-beetle'],
} satisfies Problem;
