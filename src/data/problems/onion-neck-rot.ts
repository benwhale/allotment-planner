import type { Problem } from '../../domain/types';

export default {
  id: 'onion-neck-rot',
  name: 'Onion neck rot',
  kind: 'disease',
  affects: ['allium'],
  activeMonths: [7, 8, 9, 10, 11, 12, 1, 2, 3],
  prevention: [
    'Dry bulbs fully, for two to three weeks, before you store them.',
    'Do not feed after July or bend over the tops.',
    'Store only sound bulbs with thin dry necks, somewhere cool and airy.',
    'Wait three years before you grow onions there again.',
  ],
  signs: 'Stored bulbs go soft and brown at the neck, with grey mould and black crusts.',
  whatToDo: 'Throw out soft bulbs and check the rest every couple of weeks.',
  soilPersistenceYears: 3,
  sources: ['https://www.rhs.org.uk/disease/onion-neck-rot'],
} satisfies Problem;
