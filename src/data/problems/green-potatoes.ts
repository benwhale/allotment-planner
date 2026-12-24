import type { Problem } from '../../domain/types';

export default {
  id: 'green-potatoes',
  name: 'Green potatoes',
  kind: 'disorder',
  affects: ['potato-first-early', 'potato-second-early', 'potato-maincrop'],
  activeMonths: [6, 7, 8, 9, 10, 11, 12],
  prevention: [
    'Earth up two or three times, and cover any tubers you can see.',
    'Store potatoes in the dark, in paper or hessian sacks.',
  ],
  signs: 'Green patches on the skin, where the light has got to it.',
  whatToDo:
    'Throw away any that are green all over or taste bitter, because they are poisonous. Cut small green patches off generously.',
  sources: ['https://www.rhs.org.uk/vegetables/potatoes/grow-your-own'],
} satisfies Problem;
