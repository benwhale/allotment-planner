import type { Problem } from '../../domain/types';

export default {
  id: 'common-scab',
  name: 'Common scab',
  kind: 'disease',
  affects: ['potato-first-early', 'potato-maincrop', 'potato-second-early'],
  activeMonths: [6, 7, 8, 9],
  trigger: 'dry-spell',
  prevention: [
    'Water well for the few weeks when tubers are forming, from about when the plants flower.',
    'Dig in compost, so that the soil holds water.',
    'Never lime a bed before potatoes.',
    'Choose a variety that resists it, such as King Edward or Pentland Javelin.',
  ],
  signs: 'Rough corky patches on the skins of the tubers.',
  whatToDo: 'Peel and eat them. The damage is only skin deep.',
  soilPersistenceYears: 3,
  sources: ['https://www.rhs.org.uk/disease/potato-scabs'],
} satisfies Problem;
