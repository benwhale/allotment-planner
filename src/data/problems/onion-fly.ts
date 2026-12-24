import type { Problem } from '../../domain/types';

export default {
  id: 'onion-fly',
  name: 'Onion fly',
  kind: 'pest',
  affects: ['allium'],
  activeMonths: [5, 6, 7, 8, 9],
  riskWindows: [['05-15', '07-31']],
  prevention: [
    'Grow onions from sets rather than seed, because they shrug off the first attack.',
    'Cover with insect mesh, on ground that did not grow onions last year.',
  ],
  signs:
    'Leaves go yellow and flop in June and July. White maggots in the bulb, or in the stems of seedlings.',
  whatToDo:
    'Lift damaged plants gently, with the soil round them, and bin them before the maggots crawl away.',
  soilPersistenceYears: 1,
  sources: ['https://www.rhs.org.uk/biodiversity/onion-fly'],
} satisfies Problem;
