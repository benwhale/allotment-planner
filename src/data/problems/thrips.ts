import type { Problem } from '../../domain/types';

export default {
  id: 'thrips',
  name: 'Thrips',
  kind: 'pest',
  affects: ['allium', 'pea', 'mangetout'],
  activeMonths: [6, 7, 8, 9],
  trigger: 'dry-spell',
  prevention: ['Keep plants watered in dry spells.', 'Clear away old plants after harvest.'],
  signs:
    'Fine white or silvery flecks on onion and leek leaves, or silver-brown pea pods, in hot dry weather. Tiny thin insects, often called thunder flies.',
  whatToDo: 'Water well and leave it. Pick peas young. The crop is still fine to eat.',
  sources: ['https://www.rhs.org.uk/biodiversity/thrips'],
} satisfies Problem;
