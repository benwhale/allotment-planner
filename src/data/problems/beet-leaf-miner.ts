import type { Problem } from '../../domain/types';

export default {
  id: 'beet-leaf-miner',
  name: 'Beet leaf miner',
  kind: 'pest',
  affects: ['chenopod'],
  activeMonths: [4, 5, 6, 7, 8, 9],
  riskWindows: [['04-15', '09-30']],
  prevention: [
    'Cover with insect mesh, on ground that did not grow beetroot, chard or spinach last year.',
    'Look under the leaves for small white eggs from late April and rub them off.',
  ],
  signs: 'Pale blisters in the leaves that turn brown and papery, with white maggots inside.',
  whatToDo:
    'Pinch the blisters or pick off the leaves. Beetroot still swells, and young leaves without marks are fine to eat.',
  soilPersistenceYears: 1,
  sources: ['https://www.rhs.org.uk/biodiversity/beet-leaf-miner'],
} satisfies Problem;
