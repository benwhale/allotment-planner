import type { Problem } from '../../domain/types';

export default {
  id: 'potato-cyst-nematode',
  name: 'Potato cyst eelworm',
  kind: 'pest',
  affects: [
    'potato-first-early',
    'potato-maincrop',
    'potato-second-early',
    'tomato',
    'tomato-greenhouse',
    'aubergine',
  ],
  activeMonths: [5, 6, 7, 8, 9],
  prevention: [
    'Leave as many years as you can between potato crops in the same bed.',
    'Buy certified seed potatoes.',
    'Choose a variety that resists the golden kind, such as Maris Piper, Rocket or Nadine.',
  ],
  signs:
    'Patches of weak yellow plants that die early and give few potatoes. Pinhead-sized white, yellow or brown cysts on the roots.',
  whatToDo:
    'Lift the crop as soon as it is ready. Bin the roots and tops and never compost them, and clean your boots and tools before you go to another bed.',
  soilPersistenceYears: 10,
  sources: ['https://www.rhs.org.uk/biodiversity/potato-cyst-nematodes'],
} satisfies Problem;
