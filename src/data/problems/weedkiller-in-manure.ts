import type { Problem } from '../../domain/types';

export default {
  id: 'weedkiller-in-manure',
  name: 'Weedkiller in manure',
  kind: 'disorder',
  affects: [
    'legume',
    'solanaceae',
    'chilli',
    'sweet-pepper',
    'aubergine',
    'carrot',
    'parsnip',
    'lettuce-hearting',
    'lettuce-loose-leaf',
  ],
  activeMonths: [4, 5, 6, 7, 8, 9],
  prevention: [
    'Test each load. Sow broad beans in a pot of it and in a pot of garden soil, and compare them after three weeks.',
    'Ask the supplier whether the hay, straw or pasture was sprayed for weeds.',
    'Weedkiller can last two years or more in a heap, so test old manure too.',
  ],
  signs:
    'New leaves come out narrow, cupped and fern-like, with bold veins, a few weeks after planting into manured ground or bought compost.',
  whatToDo:
    'Rake off what lies on top. What is in the soil takes a year or more to go, or less if you dig that bed over while it is warm. Test it before you plant beans or potatoes there. Never compost the manure or the damaged plants. The crop is safe to eat.',
  soilPersistenceYears: 1,
  sources: [
    'https://www.rhs.org.uk/soil-composts-mulches/weedkiller-in-manure',
    'https://www.rhs.org.uk/prevention-protection/weedkiller-damage',
    'https://www.hse.gov.uk/pesticides/using-pesticides/general/issues-associated-with-the-use-of-farm-yard-manure-containing.htm',
  ],
} satisfies Problem;
