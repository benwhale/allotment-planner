import type { Problem } from '../../domain/types';

export default {
  id: 'late-blight',
  name: 'Blight',
  kind: 'disease',
  affects: [
    'potato-first-early',
    'potato-maincrop',
    'potato-second-early',
    'tomato-greenhouse',
    'tomato',
  ],
  activeMonths: [6, 7, 8, 9, 10],
  trigger: 'hutton',
  prevention: [
    'Grow first and second earlies, which are usually up before it arrives.',
    'Choose a variety that resists it, such as Sarpo Mira potatoes or Crimson Crush tomatoes.',
    'Earth potatoes up well, so that spores cannot wash down to the tubers.',
    'Water the soil and never the leaves.',
    'Dig out every last potato, because the disease winters in tubers left behind.',
  ],
  signs:
    'Brown patches spreading in from the leaf edges, with white fluff underneath in damp weather. Dark marks on stems and brown rot on tomatoes. A whole row can collapse in days.',
  whatToDo:
    'Potatoes: cut the tops off at the ground, lift the crop two weeks later and eat it soon, because it may rot in store. Tomatoes: pick the fruit, cook what is sound at once and throw the rest away. Bin, burn or bury the plants deep, and never compost them.',
  soilPersistenceYears: 4,
  sources: [
    'https://www.rhs.org.uk/disease/potato-blight',
    'https://www.rhs.org.uk/disease/tomato-blight',
  ],
} satisfies Problem;
