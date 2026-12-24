import type { Problem } from '../../domain/types';

export default {
  id: 'squirrels',
  name: 'Squirrels',
  kind: 'pest',
  affects: [
    'sweetcorn',
    'strawberry',
    'apple',
    'pear',
    'plum',
    'cherry',
    'sunflower',
    'pea',
    'broad-bean',
  ],
  activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  prevention: [
    'Use wire for a fruit cage that is there to stay.',
    'Lay wire mesh flat over newly sown seed until it is up.',
  ],
  signs: 'Fruit and cobs taken or half eaten, seeds dug up, and bark stripped from branches.',
  whatToDo:
    'Pick what is ripe, and cover the rest with wire mesh. Squirrels bite through plastic netting.',
  sources: ['https://www.rhs.org.uk/biodiversity/grey-squirrels'],
} satisfies Problem;
