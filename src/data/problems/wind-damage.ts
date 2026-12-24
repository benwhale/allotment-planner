import type { Problem } from '../../domain/types';

export default {
  id: 'wind-damage',
  name: 'Wind damage',
  kind: 'disorder',
  affects: [
    'brussels-sprouts',
    'jerusalem-artichoke',
    'purple-sprouting-broccoli',
    'runner-bean',
    'sweetcorn',
    'winter-cauliflower',
    'kale',
    'cavolo-nero',
    'broad-bean',
    'climbing-french-bean',
  ],
  activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  trigger: 'wind',
  prevention: [
    'Plant tall brassicas firmly, and earth up the stems in autumn.',
    'Stake sprouts and sprouting broccoli before the autumn gales.',
    'Peg down nets, fleece and cloches before a windy night.',
  ],
  signs:
    'Tall plants leaning, or loose where the stem meets the soil. Torn leaves and snapped canes.',
  whatToDo: 'Tread the soil firm round the roots, and tie the plant to a stake.',
  sources: [
    'https://www.rhs.org.uk/vegetables/brussels-sprouts/grow-your-own',
    'https://www.rhs.org.uk/vegetables/broccoli/grow-your-own',
  ],
} satisfies Problem;
