import type { Problem } from '../../domain/types';

export default {
  id: 'leatherjackets',
  name: 'Leatherjackets',
  kind: 'pest',
  affects: ['brassica', 'lettuce-hearting', 'lettuce-loose-leaf', 'beetroot', 'strawberry'],
  activeMonths: [2, 3, 4, 5, 6, 7, 8, 9, 10],
  prevention: [
    'Clear grass and turn the soil over well before you plant, so that birds can find the grubs.',
    'After a bad year, water nematodes into moist soil in September.',
  ],
  signs:
    'Seedlings eaten through at soil level in spring, mostly where there was grass. Tough grey-brown grubs with no legs, just under the surface.',
  whatToDo:
    'Soak the soil in the evening and cover it with black plastic. In the morning, pick off the grubs that have come up.',
  sources: ['https://www.rhs.org.uk/biodiversity/leatherjackets'],
} satisfies Problem;
