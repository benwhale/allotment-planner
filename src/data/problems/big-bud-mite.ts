import type { Problem } from '../../domain/types';

export default {
  id: 'big-bud-mite',
  name: 'Big bud mite',
  kind: 'pest',
  affects: ['blackcurrant'],
  activeMonths: [1, 2, 3, 4, 5],
  prevention: [
    'Buy certified bushes.',
    'Choose the resistant variety Ben Hope.',
    'Do not take cuttings from affected bushes.',
  ],
  signs: 'Fat round buds in late winter, like tiny cabbages, that do not open in spring.',
  whatToDo:
    'Pick off the fat buds in winter and take them away. Dig out a bush that is badly affected once it has fruited, because the mite spreads a virus that ruins the crop.',
  sources: ['https://www.rhs.org.uk/biodiversity/blackcurrant-big-bud-mite'],
} satisfies Problem;
