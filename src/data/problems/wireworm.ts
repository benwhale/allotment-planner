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
    'Expect it in the first few years after digging up grass, and grow something else there first.',
    'Turn the soil over in winter, so that birds can find the grubs.',
    'Lift potatoes by early September.',
  ],
  signs:
    'Narrow deep tunnels in potatoes and carrots, sometimes with a thin stiff orange-brown grub inside.',
  whatToDo:
    'Lift maincrop potatoes as soon as they are ready. Use damaged ones first, as they do not store.',
  soilPersistenceYears: 3,
  sources: ['https://www.rhs.org.uk/biodiversity/wireworms'],
} satisfies Problem;
