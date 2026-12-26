import type { Problem } from '../../domain/types';

export default {
  id: 'frost-damage',
  name: 'Frost damage',
  kind: 'disorder',
  affects: [
    'apple',
    'asparagus',
    'blackcurrant',
    'cherry',
    'climbing-french-bean',
    'courgette',
    'dwarf-french-bean',
    'globe-artichoke',
    'marrow',
    'outdoor-cucumber',
    'pear',
    'plum',
    'potato-first-early',
    'potato-maincrop',
    'potato-second-early',
    'pumpkin',
    'rosemary',
    'strawberry',
    'sweetcorn',
    'winter-squash',
  ],
  activeMonths: [1, 2, 3, 4, 5, 9, 10, 11, 12],
  trigger: 'frost',
  prevention: [
    'Cover with fleece before dusk when frost is forecast, and take it off in the morning.',
    'Harden plants off for ten days to two weeks.',
    'Earth up potato shoots.',
    'Keep tender plants in until ground frosts are over, in mid or late May.',
  ],
  signs:
    'Leaves turn black or limp and glassy overnight. Strawberry flowers get a black eye, and fruit blossom turns brown.',
  whatToDo:
    'Leave plants alone until frosts are over, then cut back to sound growth. Potatoes shoot again from below.',
  sources: ['https://www.rhs.org.uk/prevention-protection/frost-damage'],
} satisfies Problem;
