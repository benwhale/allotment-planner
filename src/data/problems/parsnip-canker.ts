import type { Problem } from '../../domain/types';

export default {
  id: 'parsnip-canker',
  name: 'Parsnip canker',
  kind: 'disease',
  affects: ['parsnip'],
  activeMonths: [8, 9, 10, 11, 12, 1, 2, 3],
  trigger: 'wet-mild',
  prevention: [
    'Choose a variety that resists it, such as Gladiator, Albion or Picador.',
    'Keep the shoulders covered with soil.',
    'Improve drainage, and lime very acid soil.',
    'Sow in April or May rather than earlier, for smaller roots that suffer less.',
  ],
  signs: 'Orange-brown, purple or black rough patches, usually on the shoulder of the root.',
  whatToDo: 'Lift the crop, cut the bad parts out and use it soon.',
  soilPersistenceYears: 3,
  sources: ['https://www.rhs.org.uk/vegetables/parsnips/grow-your-own'],
} satisfies Problem;
