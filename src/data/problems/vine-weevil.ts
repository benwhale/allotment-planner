import type { Problem } from '../../domain/types';

export default {
  id: 'vine-weevil',
  name: 'Vine weevil',
  kind: 'pest',
  affects: ['blueberry', 'strawberry'],
  activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  riskWindows: [['08-01', '10-31']],
  prevention: [
    'Water nematodes into pots and beds in August or early September, while the soil is warm.',
    'Go out with a torch in June and July and pick off the beetles.',
    'Check the roots of plants you buy.',
  ],
  signs:
    'Notches round the leaf edges in summer. Later, plants wilt and lift away, with fat cream grubs eating the roots.',
  whatToDo: 'Tip the plant out, pick off every grub and replant it in fresh compost.',
  sources: ['https://www.rhs.org.uk/biodiversity/vine-weevil'],
} satisfies Problem;
