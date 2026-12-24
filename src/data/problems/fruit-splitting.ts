import type { Problem } from '../../domain/types';

export default {
  id: 'fruit-splitting',
  name: 'Split fruit',
  kind: 'disorder',
  affects: ['cherry', 'tomato-greenhouse', 'tomato'],
  activeMonths: [6, 7, 8, 9, 10],
  trigger: 'dry-spell',
  prevention: [
    'Water little and often in dry spells.',
    'Pick tomatoes as soon as they colour when heavy rain is forecast.',
    'Choose a variety that resists cracking, and mulch the soil.',
  ],
  signs: 'Skins crack open as the fruit ripens, usually after heavy rain that follows a dry spell.',
  whatToDo: 'Pick and use split fruit the same day, before mould gets in.',
  sources: ['https://www.rhs.org.uk/problems/tomatoes-fruit-splitting-and-cracking'],
} satisfies Problem;
