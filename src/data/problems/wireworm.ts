import type { Problem } from '../../domain/types';

export default {
  id: 'wireworm',
  name: 'Wireworm',
  kind: 'pest',
  affects: [
    'grazing-rye',
    'potato-first-early',
    'potato-maincrop',
    'potato-second-early',
    'carrot',
  ],
  activeMonths: [3, 4, 5, 6, 7, 8, 9, 10],
  prevention: [
    'Expect it in the first two years after digging up grass, and grow something other than potatoes and carrots there first.',
    'Keep the bed clear of grass and weeds, which is where the beetles lay their eggs.',
  ],
  signs:
    'Narrow deep tunnels in potatoes and carrots, sometimes with a thin stiff orange-brown grub inside.',
  whatToDo:
    'Put up with a few, which do little harm. There are usually far fewer within two years of digging up the grass.',
  soilPersistenceYears: 2,
  sources: ['https://www.rhs.org.uk/biodiversity/wireworms'],
} satisfies Problem;
