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
    'Test each load. Sow broad beans in half manure and half compost, and in plain compost, and compare them for four weeks.',
    'Ask the supplier whether the hay, straw or pasture was sprayed for weeds.',
    'Stack doubtful manure for at least a year.',
  ],
  signs:
    'New leaves come out narrow, cupped and fern-like, with bold veins, a few weeks after planting into manured ground or bought compost.',
  whatToDo:
    'Use no more of that manure. Dig the bed over several times while the soil is warm, so that it breaks down, and grow sweetcorn there next.',
  soilPersistenceYears: 1,
  sources: [
    'https://www.rhs.org.uk/soil-composts-mulches/weedkiller-in-manure',
    'https://www.hse.gov.uk/pesticides/using-pesticides/general/issues-associated-with-the-use-of-farm-yard-manure-containing.htm',
  ],
} satisfies Problem;
