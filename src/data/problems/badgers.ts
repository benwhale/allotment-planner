import type { Problem } from '../../domain/types';

export default {
  id: 'badgers',
  name: 'Badgers',
  kind: 'pest',
  affects: ['sweetcorn'],
  activeMonths: [7, 8, 9],
  prevention: [
    'Put stout wire mesh round sweetcorn before the cobs fill, dug in at least 50 cm deep.',
    'Ask your local badger group before you use an electric fence, because it can kill smaller animals.',
    'Pick cobs as soon as they are ready.',
  ],
  signs:
    'Sweetcorn stems flattened and the cobs stripped, usually in one night, just before you meant to pick them. Snuffled holes and torn turf nearby.',
  whatToDo:
    'Pick anything close to ripe today. Badgers and their setts are protected by law, so all you can do is keep them out.',
  sources: ['https://www.rhs.org.uk/biodiversity/badgers'],
} satisfies Problem;
