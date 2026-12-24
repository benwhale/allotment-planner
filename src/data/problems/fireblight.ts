import type { Problem } from '../../domain/types';

export default {
  id: 'fireblight',
  name: 'Fireblight',
  kind: 'disease',
  affects: ['apple', 'pear'],
  activeMonths: [5, 6, 7, 8, 9, 10],
  trigger: 'wet-mild',
  prevention: ['Take off any late blossom before it opens.', 'Check pears most closely.'],
  signs:
    'Blossom and young shoots wilt, turn brown and hang on as if burnt. The wood under the bark is stained red-brown.',
  whatToDo:
    'Cut back to 30 cm below the stain, or 60 cm on a large branch, and burn or bin it. Clean the saw between cuts.',
  sources: ['https://www.rhs.org.uk/disease/fireblight'],
} satisfies Problem;
