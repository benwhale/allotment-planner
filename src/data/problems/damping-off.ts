import type { Problem } from '../../domain/types';

export default {
  id: 'damping-off',
  name: 'Damping off',
  kind: 'disease',
  affects: [
    'brassica',
    'solanaceae',
    'cucurbit',
    'umbellifer',
    'chenopod',
    'leek',
    'onion',
    'aubergine',
    'chilli',
    'sweet-pepper',
    'lettuce-hearting',
    'lettuce-loose-leaf',
    'basil',
    'cosmos',
    'zinnia',
  ],
  activeMonths: [1, 2, 3, 4, 5, 6, 7],
  prevention: [
    'Use new seed compost, and scrub old pots and trays before you use them again. Never sow in any that have had it.',
    'Sow thinly, and give seedlings light and moving air.',
    'Water trays from the tap rather than an open butt, and only when they need it.',
  ],
  signs:
    'Seedlings in a tray flop over at the base and die in patches, often with white mould on the compost.',
  whatToDo:
    'It spreads fast, so throw out the affected patch with its compost, or the whole tray. Sow again in fresh compost.',
  sources: ['https://www.rhs.org.uk/disease/damping-off'],
} satisfies Problem;
