import type { Problem } from '../../domain/types';

export default {
  id: 'woolly-aphid',
  name: 'Woolly aphid',
  kind: 'pest',
  affects: ['apple'],
  activeMonths: [4, 5, 6, 7, 8, 9, 10],
  prevention: [
    'Look over the trunk and old cuts every couple of weeks from April.',
    'Cut out lumpy shoots when you prune in winter.',
    'Leave earwigs and ladybirds alone. They usually catch up by late summer.',
  ],
  signs:
    'White fluff on the bark, first round old pruning cuts and later on young shoots, which turn lumpy.',
  whatToDo:
    'Squash the fluffy patches between finger and thumb as soon as you see them in spring. It rarely harms the crop or the tree.',
  sources: ['https://www.rhs.org.uk/biodiversity/woolly-aphid'],
} satisfies Problem;
