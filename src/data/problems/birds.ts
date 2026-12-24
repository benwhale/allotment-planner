import type { Problem } from '../../domain/types';

export default {
  id: 'birds',
  name: 'Birds',
  kind: 'pest',
  affects: [
    'autumn-raspberry',
    'beetroot',
    'blackberry',
    'blackcurrant',
    'blueberry',
    'chard',
    'cherry',
    'garlic',
    'gooseberry',
    'lambs-lettuce',
    'onion',
    'perpetual-spinach',
    'redcurrant',
    'shallot',
    'spinach',
    'strawberry',
    'summer-raspberry',
    'sunflower',
    'sweetcorn',
    'winter-purslane',
  ],
  activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  riskWindows: [['06-01', '09-30']],
  prevention: [
    'Net soft fruit just before it colours, pulled tight so that birds cannot get caught.',
    'Cover rows of seed and new sets with netting or fleece until they are rooted.',
    'Check nets every day and take them off after picking.',
  ],
  signs:
    'Ripe fruit pecked or gone, seedlings and onion sets pulled up, or buds stripped from fruit bushes in winter.',
  whatToDo:
    'Net what is left, and pick fruit as soon as it colours. Push pulled sets and cloves back in with a trowel.',
  sources: [
    'https://www.rhs.org.uk/fruit/strawberries/grow-your-own',
    'https://www.rhs.org.uk/fruit/raspberries/grow-your-own',
    'https://www.rhs.org.uk/fruit/cherries/grow-your-own',
    'https://www.rhs.org.uk/fruit/gooseberries/grow-your-own',
    'https://www.rhs.org.uk/vegetables/onions/grow-your-own',
  ],
} satisfies Problem;
