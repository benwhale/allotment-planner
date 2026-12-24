import type { Problem } from '../../domain/types';

export default {
  id: 'magnesium-shortage',
  name: 'Short of magnesium',
  kind: 'disorder',
  affects: [
    'solanaceae',
    'apple',
    'plum',
    'summer-raspberry',
    'autumn-raspberry',
    'greenhouse-cucumber',
  ],
  activeMonths: [6, 7, 8, 9, 10],
  prevention: [
    'Go easy on tomato feed. Too much potash stops the plant from taking up magnesium.',
    'Add compost every year to light sandy soil, which loses it first.',
  ],
  signs:
    'Older leaves go yellow between the veins, which stay green. Later they turn brown and drop.',
  whatToDo:
    'Wet the leaves with Epsom salts, 20 g in a litre of water, two or three times over a fortnight. Do it on a dull day, or the leaves scorch.',
  sources: ['https://www.rhs.org.uk/prevention-protection/nutrient-deficiencies'],
} satisfies Problem;
